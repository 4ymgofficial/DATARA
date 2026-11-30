/**
 * Centralized Navigation Definitions
 *
 * Defines route maps for Public marketing pages, Customer dashboard,
 * Reseller dashboard, and Admin operations console. Every href here
 * corresponds to an implemented App Router page so zero dead links exist.
 */

export type NavIconName =
  | 'layout-dashboard'
  | 'wifi'
  | 'phone'
  | 'zap'
  | 'tv'
  | 'gift'
  | 'bell'
  | 'layers'
  | 'wallet'
  | 'receipt'
  | 'user'
  | 'life-buoy'
  | 'users'
  | 'trending-up'
  | 'bar-chart'
  | 'building'
  | 'radio'
  | 'package'
  | 'shopping-bag'
  | 'server'
  | 'credit-card'
  | 'file-text'
  | 'settings';

export interface NavItem {
  readonly label: string;
  readonly href: string;
  readonly icon: NavIconName;
  readonly group?: string;
  readonly description?: string;
}

export interface PublicNavLink {
  readonly label: string;
  readonly href: string;
}

export const PUBLIC_NAV_LINKS: readonly PublicNavLink[] = [
  { label: 'Services', href: '/services' },
  { label: 'Resellers', href: '/reseller' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
] as const;

export const CUSTOMER_NAV_ITEMS: readonly NavItem[] = [
  { label: 'Home', href: '/dashboard', icon: 'layout-dashboard', group: 'Overview', description: 'Account summary, quick actions and activity' },
  { label: 'Buy Data', href: '/dashboard/buy-data', icon: 'wifi', group: 'Services', description: 'Purchase retail mobile data bundles' },
  { label: 'Airtime', href: '/dashboard/airtime', icon: 'phone', group: 'Services', description: 'Airtime catalogue and provider status' },
  { label: 'Bills & TV', href: '/dashboard/bills', icon: 'zap', group: 'Services', description: 'Electricity meter recharge and Cable TV bouquet renewals' },
  { label: 'Gift Cards & Gaming', href: '/dashboard/digital-products', icon: 'gift', group: 'Services', description: 'Digital game tokens and store gift cards' },
  { label: 'Wallet', href: '/dashboard/wallet', icon: 'wallet', group: 'Wallet & Activity', description: 'NGN wallet ledger and funding architecture' },
  { label: 'Transactions', href: '/dashboard/transactions', icon: 'receipt', group: 'Wallet & Activity', description: 'Order receipts and payment history' },
  { label: 'Notifications', href: '/dashboard/notifications', icon: 'bell', group: 'Wallet & Activity', description: 'Activity alerts and order updates' },
  { label: 'Profile', href: '/dashboard/profile', icon: 'user', group: 'Account', description: 'Personal details and security preferences' },
  { label: 'Business & Bulk', href: '/dashboard/business', icon: 'building', group: 'Account', description: 'Organization account, beneficiaries and bulk services' },
  { label: 'Referrals', href: '/dashboard/referrals', icon: 'gift', group: 'Account', description: 'Referral code, progress and confirmed rewards' },
  { label: 'Support', href: '/dashboard/support', icon: 'life-buoy', group: 'Account', description: 'Dispute resolution and help desk' },
] as const;

export const RESELLER_NAV_ITEMS: readonly NavItem[] = [
  { label: 'Home', href: '/reseller', icon: 'layout-dashboard', group: 'Overview', description: 'Wholesale digital services overview' },
  { label: 'Buy Data', href: '/reseller/buy-data', icon: 'wifi', group: 'Wholesale Services', description: 'Purchase bundles at reseller tier pricing' },
  { label: 'Airtime', href: '/reseller/airtime', icon: 'phone', group: 'Wholesale Services', description: 'Wholesale VTU top-up with margin discounts' },
  { label: 'Bills & TV', href: '/reseller/bills', icon: 'zap', group: 'Wholesale Services', description: 'Electricity & Cable TV subscription renewals' },
  { label: 'Digital Vouchers', href: '/reseller/digital-products', icon: 'gift', group: 'Wholesale Services', description: 'Wholesale digital vouchers and tokens' },
  { label: 'Wallet', href: '/reseller/wallet', icon: 'wallet', group: 'Finance & Sales', description: 'Fund reseller wallet and inspect double-entry ledger' },
  { label: 'Transactions', href: '/reseller/transactions', icon: 'receipt', group: 'Finance & Sales', description: 'Wholesale orders and ledger settlements' },
  { label: 'Customers', href: '/reseller/customers', icon: 'users', group: 'Finance & Sales', description: 'Manage downstream retail buyers' },
  { label: 'Earnings', href: '/reseller/earnings', icon: 'trending-up', group: 'Finance & Sales', description: 'Margin spreads and commission tracking' },
  { label: 'Analytics', href: '/reseller/analytics', icon: 'bar-chart', group: 'Finance & Sales', description: 'Network mix and sales velocity' },
  { label: 'Storefront', href: '/reseller/storefront', icon: 'shopping-bag', group: 'Store & Account', description: 'Configure your DATARA-branded public store' },
  { label: 'Notifications', href: '/reseller/notifications', icon: 'bell', group: 'Store & Account', description: 'Service updates and wholesale alerts' },
  { label: 'Profile', href: '/reseller/profile', icon: 'user', group: 'Store & Account', description: 'Business profile and settlement settings' },
] as const;

export const ADMIN_NAV_ITEMS: readonly NavItem[] = [
  { label: 'Home', href: '/admin', icon: 'layout-dashboard', group: 'Overview', description: 'Platform health and operational metrics' },
  { label: 'Customers', href: '/admin/users', icon: 'users', group: 'Accounts', description: 'Retail customer directory and status' },
  { label: 'Resellers', href: '/admin/resellers', icon: 'building', group: 'Accounts', description: 'Wholesale partner accounts and tiers' },
  { label: 'Businesses', href: '/admin/business', icon: 'building', group: 'Accounts', description: 'Organization profiles and spending caps' },
  { label: 'Digital Services', href: '/admin/services', icon: 'layers', group: 'Catalogue', description: 'Multi-service providers, products and catalogue' },
  { label: 'Networks', href: '/admin/networks', icon: 'radio', group: 'Catalogue', description: 'Nigerian MNO configurations and routing' },
  { label: 'Data Bundles', href: '/admin/bundles', icon: 'package', group: 'Catalogue', description: 'Product catalogue and price books' },
  { label: 'Orders', href: '/admin/orders', icon: 'shopping-bag', group: 'Fulfilment & Finance', description: 'End-to-end order and fulfilment queue' },
  { label: 'Suppliers', href: '/admin/suppliers', icon: 'server', group: 'Fulfilment & Finance', description: 'Upstream aggregator adapters and mappings' },
  { label: 'Payments', href: '/admin/payments', icon: 'credit-card', group: 'Fulfilment & Finance', description: 'Paystack settlements and webhook logs' },
  { label: 'Support Inbox', href: '/admin/support', icon: 'life-buoy', group: 'Operations', description: 'Customer requests and escalations' },
  { label: 'Referral Campaigns', href: '/admin/referrals', icon: 'gift', group: 'Operations', description: 'Manage referral eligibility and ledger-backed rewards' },
  { label: 'Notifications', href: '/admin/notifications', icon: 'bell', group: 'Operations', description: 'Account and platform activity alerts' },
  { label: 'Reports', href: '/admin/reports', icon: 'file-text', group: 'Operations', description: 'Reconciliation and ledger audit exports' },
  { label: 'Settings', href: '/admin/settings', icon: 'settings', group: 'Operations', description: 'Platform configuration and access control' },
] as const;

export const PORTAL_SWITCHER_LINKS = [
  { role: 'customer', label: 'Customer Portal', href: '/dashboard' },
  { role: 'reseller', label: 'Reseller Portal', href: '/reseller' },
  { role: 'admin', label: 'Admin Console', href: '/admin' },
] as const;
