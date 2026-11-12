/**
 * Price List CSV Export & Template Generator
 * Feature: 012-price-list-engine (US8: T074)
 */

export interface PriceExportRow {
  productSku: string
  productName: string
  variantSku?: string | null
  variantName?: string | null
  uomCode: string
  unitPrice: string
  tierMinQty?: string | null
  tierUnitPrice?: string | null
}

export class PriceExportGenerator {
  public static readonly CSV_HEADERS = [
    'product_sku',
    'product_name',
    'variant_sku',
    'variant_name',
    'uom_code',
    'unit_price',
    'tier_min_qty',
    'tier_unit_price',
  ]

  /**
   * Generates a downloadable CSV string from price items
   */
  public static generateCsv(rows: PriceExportRow[]): string {
    const lines: string[] = [this.CSV_HEADERS.join(',')]

    for (const r of rows) {
      const escape = (val: string | null | undefined) => {
        if (!val) return ''
        const str = String(val)
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
          return `"${str.replace(/"/g, '""')}"`
        }
        return str
      }

      lines.push(
        [
          escape(r.productSku),
          escape(r.productName),
          escape(r.variantSku),
          escape(r.variantName),
          escape(r.uomCode),
          escape(r.unitPrice),
          escape(r.tierMinQty),
          escape(r.tierUnitPrice),
        ].join(',')
      )
    }

    return lines.join('\n')
  }

  /**
   * Generates an empty CSV template with standard headers and sample rows
   */
  public static generateTemplateCsv(): string {
    return [
      this.CSV_HEADERS.join(','),
      'SKU-PROD-001,Widget Standard,,,PCS,100.0000,10.0000,90.0000',
      'SKU-PROD-002,Widget Deluxe,VAR-DELUXE-RED,Red Deluxe,PCS,150.0000,,',
    ].join('\n')
  }
}
