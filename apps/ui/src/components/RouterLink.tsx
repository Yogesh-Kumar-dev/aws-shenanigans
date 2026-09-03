import Link, { type LinkProps } from '@cloudscape-design/components/link'
import { useNavigate } from 'react-router-dom'

type RouterLinkProps = Omit<LinkProps, 'onFollow'> & { href: string }

export default function RouterLink({ href, children, ...rest }: RouterLinkProps) {
  const navigate = useNavigate()
  return (
    <Link
      {...rest}
      href={href}
      onFollow={(event) => {
        if (event.detail.external) {
          return
        }
        event.preventDefault()
        navigate(href)
      }}
    >
      {children}
    </Link>
  )
}