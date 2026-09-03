interface InlineCodeProps {
  children: string
}

export default function InlineCode({ children }: InlineCodeProps) {
  return <code className="app-inline-code">{children}</code>
}