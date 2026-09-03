import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation'

export const navHeader: SideNavigationProps.Header = {
  text: 'AWS Automation',
  href: '/',
}

export const navItems: SideNavigationProps.Item[] = [
  { type: 'link', text: 'Home', href: '/' },
  { type: 'link', text: 'Dashboard', href: '/dashboard' },
  { type: 'divider' },
  { type: 'link', text: 'Node', href: '/node' },
  {
    type: 'expandable-link-group',
    text: 'Python',
    href: '/python',
    defaultExpanded: true,
    items: [
      { type: 'link', text: 'Budget Alert', href: '/python/budget-alert' },
      { type: 'link', text: 'EC2 Scheduler', href: '/python/ec2-scheduler' },
    ],
  },
]