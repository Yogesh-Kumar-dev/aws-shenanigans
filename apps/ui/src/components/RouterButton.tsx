import Button, { type ButtonProps } from '@cloudscape-design/components/button'
import { useNavigate } from 'react-router-dom'

type RouterButtonProps = Omit<ButtonProps, 'onFollow'> & { href: string }

export default function RouterButton({ href, children, ...rest }: RouterButtonProps) {
  const navigate = useNavigate()
  return (
    <Button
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
    </Button>
  )
}