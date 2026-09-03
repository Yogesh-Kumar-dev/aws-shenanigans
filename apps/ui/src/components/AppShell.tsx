import { useState } from 'react'
import AppLayout from '@cloudscape-design/components/app-layout'
import SideNavigation, { type SideNavigationProps } from '@cloudscape-design/components/side-navigation'
import TopNavigation from '@cloudscape-design/components/top-navigation'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { navHeader, navItems } from '../navigation'
import { useColorMode } from '../hooks/useColorMode'

export default function AppShell() {
  const [navigationOpen, setNavigationOpen] = useState(false)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [mode, toggleMode] = useColorMode()

  const onFollow: SideNavigationProps['onFollow'] = (event) => {
    if (event.detail.external) {
      return
    }
    event.preventDefault()
    setNavigationOpen(false)
    navigate(event.detail.href)
  }

  return (
    <>
      <TopNavigation
        identity={{
          title: 'AWS Automation',
          href: '/',
          onFollow: (event) => {
            event.preventDefault()
            navigate('/')
          },
        }}
        utilities={[
          {
            type: 'button',
            text: mode === 'dark' ? 'Light mode' : 'Dark mode',
            iconName: 'light-dark',
            ariaLabel: 'Switch between dark and light mode',
            onClick: toggleMode,
          },
        ]}
      />
      <AppLayout
        navigation={
          <SideNavigation header={navHeader} items={navItems} activeHref={pathname} onFollow={onFollow} />
        }
        navigationOpen={navigationOpen}
        onNavigationChange={(event) => setNavigationOpen(event.detail.open)}
        toolsHide
        content={<Outlet />}
      />
    </>
  )
}