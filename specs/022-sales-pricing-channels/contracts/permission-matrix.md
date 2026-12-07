# RBAC Permission Catalog & Role Matrix: Feature 022

**Convention**: `module.resource.action` (matching `src/modules/rbac/registry/permissions.catalog.ts`).  
**Seeding Rules**: Idempotent `ON CONFLICT (key) DO UPDATE` for `permissions`; `ON CONFLICT (role_id, permission_id) DO NOTHING` for baseline `role_permissions`; never reset or overwrite existing customized role assignments; never auto-grant sensitive override/approval/export permissions to standard sales or cashier roles.

---

## 1. Permission Registry Plan (Reuse vs. New)

| Permission Key | Status | Module Key | Screen Key | Sensitivity | Description |
|---|---|---|---|---|---|
| `sales.settings.view` | **Reuse** | `sales` | `sales.settings` | STANDARD | View Sales Settings hub |
| `sales.settings.manage` | **Reuse** | `sales` | `sales.settings` | CRITICAL | Manage general sales settings |
| `sales.settings.policies.manage` | **Reuse** | `sales` | `sales.settings` | CRITICAL | Manage sales policy rules |
| `sales.settings.update` | **Add** | `sales` | `sales.settings` | CRITICAL | Update Sales Settings configuration |
| `sales.settings.general.manage` | **Add** | `sales` | `sales.settings` | SENSITIVE | Manage general sales & recalculation settings |
| `sales.settings.channels.view` | **Add** | `sales` | `sales.settings` | STANDARD | View sales channel assignments in Sales Settings |
| `sales.settings.channels.manage` | **Add** | `sales` | `sales.settings` | SENSITIVE | Manage channel eligibility in Sales Settings |
| `sales.settings.default_channel.manage` | **Add** | `sales` | `sales.settings` | SENSITIVE | Configure company/role/user default sales channels |
| `sales.settings.pricing.manage` | **Add** | `sales` | `sales.settings` | CRITICAL | Manage centralized pricing engine settings |
| `sales.settings.override_limits.manage` | **Add** | `sales` | `sales.settings` | CRITICAL | Configure price override limits & policies |
| `sales.settings.minimum_price.manage` | **Add** | `sales` | `sales.settings` | CRITICAL | Configure minimum selling price policies |
| `sales.settings.customer_pricing.manage` | **Add** | `sales` | `sales.settings` | SENSITIVE | Configure customer-specific pricing settings |
| `sales.settings.promotions.manage` | **Add** | `sales` | `sales.settings` | SENSITIVE | Configure promotion & minimum-price interaction settings |
| `sales.settings.approvals.manage` | **Add** | `sales` | `sales.settings` | CRITICAL | Configure pricing exception approval rules |
| `sales.channels.assign_users` | **Add** | `sales_channels` | `sales_channels.detail` | SENSITIVE | Assign default/allowed sales channels to users |
| `sales.channels.assign_roles` | **Add** | `sales_channels` | `sales_channels.detail` | SENSITIVE | Assign default/allowed sales channels & priority to roles |
| `sales.pricing.view` | **Add** | `price_lists` | `products.price_lists` | STANDARD | View pricing rules and resolved price sources |
| `sales.pricing.resolve` | **Add** | `price_lists` | `products.price_lists.preview` | STANDARD | Execute pricing engine resolution & preview |
| `sales.pricing.customer_specific.view` | **Add** | `price_lists` | `customers.detail` | STANDARD | View customer-specific pricing rules |
| `sales.pricing.customer_specific.create` | **Add** | `price_lists` | `customers.detail` | ELEVATED | Create customer-specific pricing rules |
| `sales.pricing.customer_specific.update` | **Add** | `price_lists` | `customers.detail` | ELEVATED | Update customer-specific pricing rules |
| `sales.pricing.customer_specific.delete` | **Add** | `price_lists` | `customers.detail` | SENSITIVE | Deactivate/remove customer-specific pricing rules |
| `sales.pricing.override` | **Add** | `sales` | `sales.orders.create` | SENSITIVE | Apply manual price override within policy limit |
| `sales.pricing.override_request` | **Add** | `sales` | `sales.orders.create` | STANDARD | Submit price override approval request above limit |
| `sales.pricing.override_approve` | **Add** | `sales` | `sales.orders.detail` | CRITICAL | Approve manual price override requests |
| `sales.pricing.override_reject` | **Add** | `sales` | `sales.orders.detail` | SENSITIVE | Reject manual price override requests |
| `sales.pricing.minimum_price.view` | **Add** | `price_lists` | `products.list` | STANDARD | View product/variant minimum selling prices |
| `sales.pricing.minimum_price.manage` | **Add** | `price_lists` | `products.list` | CRITICAL | Create/update product & variant minimum selling prices |
| `sales.pricing.minimum_price.override` | **Add** | `sales` | `sales.orders.detail` | CRITICAL | Approve or execute below-minimum price exceptions |
| `sales.pricing.audit.view` | **Add** | `sales` | `sales.settings` | SENSITIVE | View immutable price change audit history |
| `sales.pricing.audit.export` | **Add** | `sales` | `sales.settings` | CRITICAL | Export price change audit history |
| `sales.promotions.channels.view` | **Add** | `promotions` | `promotions.catalog.detail` | STANDARD | View channel eligibility on promotions |
| `sales.promotions.channels.manage` | **Add** | `promotions` | `promotions.catalog.detail` | ELEVATED | Manage channel eligibility on promotions |
| `users.sales_channel.manage` | **Add** | `security` | `security.users.detail` | SENSITIVE | Manage user default & allowed sales channels |
| `roles.sales_channel.manage` | **Add** | `security` | `security.roles.detail` | SENSITIVE | Manage role default & allowed sales channels |
| `users.pricing_policy.manage` | **Add** | `security` | `security.users.detail` | CRITICAL | Manage user-level price override limits |
| `roles.pricing_policy.manage` | **Add** | `security` | `security.roles.detail` | CRITICAL | Manage role-level price override limits |

*(Existing `sales_channels.{view,create,update,activate,deactivate}`, `sales.orders.override_price`, `pos.price.override`, `sales.audit.{view,export}`, and `promotions.*` keys are preserved and reused.)*

---

## 2. Baseline Role-Permission Matrix (Mapped to Existing `default-roles.ts` Keys)

| Capability Group | `sales_representative` / `sales_associate` / `pos_cashier` | `sales_supervisor` / `pos_supervisor` | `sales_manager` | `pricing_manager` | `marketing_manager` | `channel_manager` | `sales_auditor` / `auditor` |
|---|---|---|---|---|---|---|---|
| View Sales Settings | No | No | Yes | Yes | Yes | Yes | Read-only (`view`) |
| Manage Settings & Default Channels | No | No | `general`, `approvals` | `pricing`, `override_limits`, `minimum_price`, `customer_pricing` | `promotions` | `channels`, `default_channel` | No |
| Manual Price Override (within limit) | `override_request` only | `override` + `override_request` | `override` + `override_request` | `override` | No | No | No |
| Approve Price Override / Min Price | No | Policy-based (`override_approve`) | `override_approve/reject`, `minimum_price.override` | `override_approve/reject`, `minimum_price.override` | No | No | No |
| Manage Customer Pricing Rules | `view` only | `view` | `view`, `create`, `update` | Full CRUD | No | `view` | `view` |
| Manage Minimum Selling Prices | No | `view` | `view` | Full (`view`, `manage`) | No | `view` | `view` |
| Manage Promotion Channels | No | No | `view` | `view` | Full (`view`, `manage`) | `view`, `manage` | `view` |
| View / Export Price Audit | Own orders only | Relevant | View | View + Export | View | View | View + Export (`sales_auditor`) |
