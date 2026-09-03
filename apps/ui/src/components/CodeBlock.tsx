interface CodeBlockProps {
  children: string
}

export default function CodeBlock({ children }: CodeBlockProps) {
  return <pre className="app-codeblock">{children}</pre>
}