import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import Container from '@cloudscape-design/components/container'
import SpaceBetween from '@cloudscape-design/components/space-between'
import Table, { type TableProps } from '@cloudscape-design/components/table'

interface Endpoint {
  method: string
  path: string
  description: string
}

const v1Endpoints: Endpoint[] = [
  { method: 'POST', path: '/tasks', description: 'Create a task.' },
  { method: 'GET', path: '/tasks', description: 'List tasks (with filters).' },
  { method: 'GET', path: '/tasks/{id}', description: 'Get a task by id.' },
  { method: 'PUT', path: '/tasks/{id}', description: 'Update writable fields.' },
  { method: 'DELETE', path: '/tasks/{id}', description: 'Delete a task.' },
]

const endpointColumns: TableProps.ColumnDefinition<Endpoint>[] = [
  { id: 'method', header: 'Method', cell: (endpoint) => endpoint.method },
  { id: 'path', header: 'Path', cell: (endpoint) => endpoint.path },
  { id: 'description', header: 'Description', cell: (endpoint) => endpoint.description },
]

export default function NodePage() {
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Node.js-runtime tasks CRUD API — API Gateway (HTTP API) + Lambda + DynamoDB, with Swagger UI at /docs."
        >
          Node — Tasks CRUD API
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Request path</Header>}>
          <pre className="app-codeblock">{'Swagger UI  ->  API Gateway (HTTP API)  ->  Lambda  ->  DynamoDB'}</pre>
        </Container>

        <Container header={<Header variant="h2">Two Lambda architectures</Header>}>
          <ul>
            <li>
              <b>v1 — one Lambda per route.</b> Five single-purpose functions (create, list, get, update,
              delete). Fine-grained IAM, metrics, and logs per route; a bad deploy only affects one route.
            </li>
            <li>
              <b>v2 — one Lambda for everything.</b> A single function wired to all /v2/tasks routes that
              switches on the HTTP method. Fewer moving parts and one warm container for every route, at the
              cost of coarser IAM, metrics, and logs.
            </li>
          </ul>
        </Container>

        <Table
          columnDefinitions={endpointColumns}
          items={v1Endpoints}
          variant="embedded"
          trackBy="path"
          empty="No endpoints"
          header={<Header variant="h2">v1 endpoints</Header>}
        />
      </SpaceBetween>
    </ContentLayout>
  )
}