import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import SpaceBetween from '@cloudscape-design/components/space-between'
import Cards, { type CardsProps } from '@cloudscape-design/components/cards'
import Table, { type TableProps } from '@cloudscape-design/components/table'
import StatusIndicator, { type StatusIndicatorProps } from '@cloudscape-design/components/status-indicator'
import RouterLink from '../components/RouterLink'

interface LambdaEntry {
  id: string
  name: string
  runtime: string
  trigger: string
  description: string
  status: string
  statusType: StatusIndicatorProps['type']
}

interface ServiceTile {
  id: string
  name: string
  status: string
  statusType: StatusIndicatorProps['type']
  runtime: string
  trigger: string
}

const serviceTiles: ServiceTile[] = [
  {
    id: 'budget-alert',
    name: 'Budget Alert',
    status: 'Healthy',
    statusType: 'success',
    runtime: 'Python 3.12',
    trigger: 'cron(30 2 * * ? *) · 08:00 IST',
  },
  {
    id: 'ec2-scheduler',
    name: 'EC2 Scheduler',
    status: 'Healthy',
    statusType: 'success',
    runtime: 'Python 3.12',
    trigger: 'cron(30 2 * * ? *) · 08:00 IST · cron(30 17 * * ? *) · 23:00 IST',
  },
  {
    id: 'tasks-api',
    name: 'Tasks API',
    status: 'Healthy',
    statusType: 'success',
    runtime: 'Node.js',
    trigger: 'HTTP API · /tasks · /v2/tasks',
  },
]

const serviceCardDefinition: CardsProps.CardDefinition<ServiceTile> = {
  header: (tile) => tile.name,
  sections: [
    {
      id: 'status',
      header: 'Status',
      content: (tile) => (
        <StatusIndicator type={tile.statusType} iconAriaLabel={tile.status}>
          {tile.status}
        </StatusIndicator>
      ),
    },
    { id: 'runtime', header: 'Runtime', content: (tile) => tile.runtime },
    { id: 'trigger', header: 'Trigger', content: (tile) => tile.trigger },
  ],
}

const entries: LambdaEntry[] = [
  {
    id: 'budget-alert',
    name: 'budget-alert',
    runtime: 'Python 3.12',
    trigger: 'cron(30 2 * * ? *) · 08:00 IST',
    description: 'Daily Free Tier usage report to Telegram',
    status: 'Healthy',
    statusType: 'success',
  },
  {
    id: 'ec2-scheduler-start',
    name: 'ec2-scheduler (start)',
    runtime: 'Python 3.12',
    trigger: 'cron(30 2 * * ? *) · 08:00 IST',
    description: 'Starts the reserved EC2 instance',
    status: 'Healthy',
    statusType: 'success',
  },
  {
    id: 'ec2-scheduler-stop',
    name: 'ec2-scheduler (stop)',
    runtime: 'Python 3.12',
    trigger: 'cron(30 17 * * ? *) · 23:00 IST',
    description: 'Stops the reserved EC2 instance',
    status: 'Healthy',
    statusType: 'success',
  },
  {
    id: 'tasks-v1',
    name: 'tasks (v1) × 5',
    runtime: 'Node.js',
    trigger: 'HTTP API · /tasks',
    description: 'create · list · get · update · delete — one Lambda per route',
    status: 'Healthy',
    statusType: 'success',
  },
  {
    id: 'tasks-v2',
    name: 'tasks-v2',
    runtime: 'Node.js',
    trigger: 'HTTP API · /v2/tasks',
    description: 'Single Lambda that switches on the HTTP method',
    status: 'Healthy',
    statusType: 'success',
  },
]

const columnDefinitions: TableProps.ColumnDefinition<LambdaEntry>[] = [
  { id: 'name', header: 'Function', minWidth: 200, cell: (entry) => entry.name },
  { id: 'runtime', header: 'Runtime', minWidth: 120, cell: (entry) => entry.runtime },
  { id: 'trigger', header: 'Trigger', minWidth: 260, cell: (entry) => entry.trigger },
  { id: 'description', header: 'Description', minWidth: 320, cell: (entry) => entry.description },
  {
    id: 'status',
    header: 'Status',
    cell: (entry) => (
      <StatusIndicator type={entry.statusType} iconAriaLabel={entry.status}>
        {entry.status}
      </StatusIndicator>
    ),
  },
]

export default function DashboardPage() {
  return (
    <ContentLayout
      header={
        <Header variant="h1" description="At-a-glance status of every deployed service.">
          Dashboard
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Cards
          variant="full-page"
          cardsPerRow={[{ cards: 3 }]}
          items={serviceTiles}
          trackBy="id"
          cardDefinition={serviceCardDefinition}
        />

        <Table
          columnDefinitions={columnDefinitions}
          items={entries}
          variant="embedded"
          trackBy="id"
          empty="No functions yet"
          header={
            <Header
              variant="h2"
              info={<RouterLink variant="info" href="/python/budget-alert">Info</RouterLink>}
            >
              Deployed functions
            </Header>
          }
        />
      </SpaceBetween>
    </ContentLayout>
  )
}