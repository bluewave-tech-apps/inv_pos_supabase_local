import { prisma } from '@/lib/db/prisma'
import type {
  SubmitForApprovalInput,
  ApproveProductInput,
  RejectProductInput,
  ActivateProductInput,
  DeactivateProductInput,
  ArchiveProductInput,
} from '../schemas/lifecycle.schema'
import type {
  ProductApprovalHistoryDto,
  ProductStatus,
  ProductLifecycleTransitionResult,
} from '../types/products.types'

export class LifecycleTransitionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LifecycleTransitionError'
  }
}

export class AntiSelfApprovalError extends Error {
  constructor(message = 'Segregation of Duties violation: The creator of a product cannot approve their own submission.') {
    super(message)
    this.name = 'AntiSelfApprovalError'
  }
}

export class VariantCompletenessError extends Error {
  constructor(message = 'Cannot activate variant-enabled product with zero active variants.') {
    super(message)
    this.name = 'VariantCompletenessError'
  }
}

export class LifecycleService {
  /**
   * Validate completeness for activation or approval submission
   */
  static async validateProductCompleteness(productId: bigint): Promise<void> {
    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        productCode: true,
        name: true,
        primarySku: true,
        categoryId: true,
        baseUomId: true,
        hasVariants: true,
      },
    })

    if (!product) {
      throw new LifecycleTransitionError(`Product ID ${productId} not found`)
    }

    if (!product.productCode || !product.name || !product.primarySku) {
      throw new LifecycleTransitionError('Product master missing mandatory code, name, or primary SKU')
    }

    if (product.hasVariants) {
      const variantCount = await prisma.productVariant.count({
        where: {
          productId,
          isActive: true,
          deletedAt: null,
        },
      })
      if (variantCount === 0) {
        throw new VariantCompletenessError()
      }
    }
  }

  /**
   * Submit product for formal approval (DRAFT | REJECTED -> PENDING_APPROVAL)
   */
  static async submitForApproval(
    companyId: bigint,
    employeeId: bigint | null,
    input: SubmitForApprovalInput
  ): Promise<ProductLifecycleTransitionResult> {
    const productId = BigInt(input.productId)
    const product = await prisma.product.findUnique({
      where: { id: productId },
    })

    if (!product || product.companyId !== companyId || product.deletedAt !== null) {
      throw new LifecycleTransitionError(`Product ID ${input.productId} not found`)
    }

    if (product.status !== 'DRAFT' && product.status !== 'REJECTED') {
      throw new LifecycleTransitionError(
        `Cannot submit product with status '${product.status}' for approval. Must be 'DRAFT' or 'REJECTED'.`
      )
    }

    await this.validateProductCompleteness(productId)

    return prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: productId },
        data: { status: 'PENDING_APPROVAL' },
      })

      if (employeeId) {
        await tx.productApprovalHistory.create({
          data: {
            companyId,
            productId,
            action: 'SUBMIT',
            fromStatus: product.status,
            toStatus: 'PENDING_APPROVAL',
            performedByEmployeeId: employeeId,
            comments: input.notes || 'Submitted for formal review',
          },
        })
      }

      return {
        success: true,
        id: updated.id.toString(),
        status: updated.status as ProductStatus,
      }
    })
  }

  /**
   * Approve product (PENDING_APPROVAL -> ACTIVE) with Anti-Self-Approval check
   */
  static async approveProduct(
    companyId: bigint,
    approverEmployeeId: bigint | null,
    input: ApproveProductInput,
    options: { allowSelfApproval?: boolean } = {}
  ): Promise<ProductLifecycleTransitionResult> {
    const productId = BigInt(input.productId)
    const product = await prisma.product.findUnique({
      where: { id: productId },
    })

    if (!product || product.companyId !== companyId || product.deletedAt !== null) {
      throw new LifecycleTransitionError(`Product ID ${input.productId} not found`)
    }

    if (product.status !== 'PENDING_APPROVAL') {
      throw new LifecycleTransitionError(
        `Cannot approve product with status '${product.status}'. Must be 'PENDING_APPROVAL'.`
      )
    }

    // Segregation of Duties / Anti-Self-Approval
    const allowSelf = options.allowSelfApproval ?? false
    if (!allowSelf && approverEmployeeId && product.createdByEmployeeId) {
      if (approverEmployeeId === product.createdByEmployeeId) {
        throw new AntiSelfApprovalError()
      }
    }

    await this.validateProductCompleteness(productId)

    return prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: productId },
        data: { status: 'ACTIVE' },
      })

      if (approverEmployeeId) {
        await tx.productApprovalHistory.create({
          data: {
            companyId,
            productId,
            action: 'APPROVE',
            fromStatus: 'PENDING_APPROVAL',
            toStatus: 'ACTIVE',
            performedByEmployeeId: approverEmployeeId,
            comments: input.notes || 'Approved for catalog activation',
          },
        })
      }

      return {
        success: true,
        id: updated.id.toString(),
        status: updated.status as ProductStatus,
      }
    })
  }

  /**
   * Reject product (PENDING_APPROVAL -> REJECTED)
   */
  static async rejectProduct(
    companyId: bigint,
    employeeId: bigint | null,
    input: RejectProductInput
  ): Promise<ProductLifecycleTransitionResult> {
    const productId = BigInt(input.productId)
    const product = await prisma.product.findUnique({
      where: { id: productId },
    })

    if (!product || product.companyId !== companyId || product.deletedAt !== null) {
      throw new LifecycleTransitionError(`Product ID ${input.productId} not found`)
    }

    if (product.status !== 'PENDING_APPROVAL') {
      throw new LifecycleTransitionError(
        `Cannot reject product with status '${product.status}'. Must be 'PENDING_APPROVAL'.`
      )
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: productId },
        data: { status: 'REJECTED' },
      })

      if (employeeId) {
        await tx.productApprovalHistory.create({
          data: {
            companyId,
            productId,
            action: 'REJECT',
            fromStatus: 'PENDING_APPROVAL',
            toStatus: 'REJECTED',
            performedByEmployeeId: employeeId,
            comments: input.reason,
          },
        })
      }

      return {
        success: true,
        id: updated.id.toString(),
        status: updated.status as ProductStatus,
      }
    })
  }

  /**
   * Directly activate product (DRAFT | INACTIVE -> ACTIVE)
   */
  static async activateProduct(
    companyId: bigint,
    employeeId: bigint | null,
    input: ActivateProductInput
  ): Promise<ProductLifecycleTransitionResult> {
    const productId = BigInt(input.productId)
    const product = await prisma.product.findUnique({
      where: { id: productId },
    })

    if (!product || product.companyId !== companyId || product.deletedAt !== null) {
      throw new LifecycleTransitionError(`Product ID ${input.productId} not found`)
    }

    if (product.status !== 'DRAFT' && product.status !== 'INACTIVE') {
      throw new LifecycleTransitionError(
        `Cannot directly activate product with status '${product.status}'. Must be 'DRAFT' or 'INACTIVE'.`
      )
    }

    await this.validateProductCompleteness(productId)

    return prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: productId },
        data: { status: 'ACTIVE' },
      })

      if (employeeId) {
        await tx.productApprovalHistory.create({
          data: {
            companyId,
            productId,
            action: 'ACTIVATE',
            fromStatus: product.status,
            toStatus: 'ACTIVE',
            performedByEmployeeId: employeeId,
            comments: input.notes || 'Product activated',
          },
        })
      }

      return {
        success: true,
        id: updated.id.toString(),
        status: updated.status as ProductStatus,
      }
    })
  }

  /**
   * Deactivate product (ACTIVE -> INACTIVE)
   */
  static async deactivateProduct(
    companyId: bigint,
    employeeId: bigint | null,
    input: DeactivateProductInput
  ): Promise<ProductLifecycleTransitionResult> {
    const productId = BigInt(input.productId)
    const product = await prisma.product.findUnique({
      where: { id: productId },
    })

    if (!product || product.companyId !== companyId || product.deletedAt !== null) {
      throw new LifecycleTransitionError(`Product ID ${input.productId} not found`)
    }

    if (product.status !== 'ACTIVE') {
      throw new LifecycleTransitionError(
        `Cannot deactivate product with status '${product.status}'. Must be 'ACTIVE'.`
      )
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: productId },
        data: { status: 'INACTIVE' },
      })

      if (employeeId) {
        await tx.productApprovalHistory.create({
          data: {
            companyId,
            productId,
            action: 'DEACTIVATE',
            fromStatus: 'ACTIVE',
            toStatus: 'INACTIVE',
            performedByEmployeeId: employeeId,
            comments: input.reason || 'Deactivated by user',
          },
        })
      }

      return {
        success: true,
        id: updated.id.toString(),
        status: updated.status as ProductStatus,
      }
    })
  }

  /**
   * Archive product (INACTIVE -> ARCHIVED)
   */
  static async archiveProduct(
    companyId: bigint,
    employeeId: bigint | null,
    input: ArchiveProductInput
  ): Promise<ProductLifecycleTransitionResult> {
    const productId = BigInt(input.productId)
    const product = await prisma.product.findUnique({
      where: { id: productId },
    })

    if (!product || product.companyId !== companyId || product.deletedAt !== null) {
      throw new LifecycleTransitionError(`Product ID ${input.productId} not found`)
    }

    if (product.status !== 'INACTIVE') {
      throw new LifecycleTransitionError(
        `Cannot archive product with status '${product.status}'. Must be 'INACTIVE' first.`
      )
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: productId },
        data: { status: 'ARCHIVED' },
      })

      if (employeeId) {
        await tx.productApprovalHistory.create({
          data: {
            companyId,
            productId,
            action: 'ARCHIVE',
            fromStatus: 'INACTIVE',
            toStatus: 'ARCHIVED',
            performedByEmployeeId: employeeId,
            comments: input.reason || 'Permanently archived',
          },
        })
      }

      return {
        success: true,
        id: updated.id.toString(),
        status: updated.status as ProductStatus,
      }
    })
  }

  /**
   * Get approval history timeline for a product
   */
  static async getApprovalHistory(
    companyId: bigint,
    productId: string
  ): Promise<ProductApprovalHistoryDto[]> {
    const history = await prisma.productApprovalHistory.findMany({
      where: {
        companyId,
        productId: BigInt(productId),
      },
      include: {
        performedByEmployee: {
          select: { firstName: true, lastName: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    return history.map((h) => ({
      id: h.id.toString(),
      companyId: h.companyId.toString(),
      productId: h.productId.toString(),
      action: h.action,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      performedByEmployeeId: h.performedByEmployeeId.toString(),
      performedByEmployeeName: h.performedByEmployee
        ? `${h.performedByEmployee.firstName} ${h.performedByEmployee.lastName}`
        : null,
      comments: h.comments,
      createdAt: h.createdAt.toISOString(),
    }))
  }
}
