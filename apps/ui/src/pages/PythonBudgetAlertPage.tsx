import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import Container from '@cloudscape-design/components/container'
import SpaceBetween from '@cloudscape-design/components/space-between'
import Table, { type TableProps } from '@cloudscape-design/components/table'
import Alert from '@cloudscape-design/components/alert'
import Box from '@cloudscape-design/components/box'
import CodeBlock from '../components/CodeBlock'
import InlineCode from '../components/InlineCode'

interface EnvVar {
  name: string
  default: string
  description: string
}

const envVars: EnvVar[] = [
  {
    name: 'TELEGRAM_BOT_TOKEN_PARAM',
    default: '/automation/<stage>/telegram/bot-token',
    description: 'SSM parameter holding the Telegram bot token (SecureString).',
  },
  {
    name: 'TELEGRAM_CHAT_ID_PARAM',
    default: '/automation/<stage>/telegram/chat-id',
    description: 'SSM parameter holding the Telegram chat id (String).',
  },
  {
    name: 'FREE_TIER_WARN_PERCENT',
    default: '10',
    description: 'Usage percentage at or above which a service counts as a warning.',
  },
  {
    name: 'FREE_TIER_REPORT_MAX_ITEMS',
    default: '3',
    description: 'Number of top usage items shown in the report.',
  },
  {
    name: 'FREE_TIER_CREDIT_WARN_USD',
    default: '50',
    description: 'Remaining credit balance at or below which the report warns.',
  },
]

const envColumns: TableProps.ColumnDefinition<EnvVar>[] = [
  { id: 'name', header: 'Environment variable', minWidth: 260, cell: (entry) => entry.name },
  { id: 'default', header: 'Default', minWidth: 200, cell: (entry) => entry.default },
  { id: 'description', header: 'Description', cell: (entry) => entry.description },
]

export default function PythonBudgetAlertPage() {
  return (
    <ContentLayout
      header={
        <Header variant="h1" description="functions/budget_alert/handler.py — Python 3.12 Lambda">
          Budget Alert
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Alert type="info" header="Use case — watch the free tier without opening the console">
          A Lambda runs every day at 08:00 IST, reads the AWS Free Tier usage API, and posts a compact HTML
          summary (with warnings and critical highlights) to a Telegram chat.
        </Alert>

        <Container header={<Header variant="h2">How it works</Header>}>
          <ol>
            <li>
              EventBridge runs the function on a daily schedule,{' '}
              <InlineCode>cron(30 2 * * ? *)</InlineCode> (02:30 UTC = 08:00 IST).
            </li>
            <li>
              <InlineCode>get_free_tier_usages(region)</InlineCode> calls the Free Tier API (
              <InlineCode>freetier:GetFreeTierUsage</InlineCode>) and normalizes every line item to an
              actual and forecast percentage of its limit.
            </li>
            <li>
              <InlineCode>get_credit_balance(region)</InlineCode> reads the remaining credit of the newer
              $200 / 6-month credit plan, plus its expiration date.
            </li>
            <li>
              <InlineCode>build_report(...)</InlineCode> formats the summary — healthy / warning / critical
              counts, the top items, the credit balance — using colored status dots.
            </li>
            <li>
              <InlineCode>send_telegram_message(...)</InlineCode> posts the message via{' '}
              <InlineCode>urllib</InlineCode>, so the package stays dependency-free.
            </li>
          </ol>
        </Container>

        <Container header={<Header variant="h2">Key code</Header>}>
          <CodeBlock>{`def handle(event, context):
    usages = get_free_tier_usages(region)        # Free Tier API line items
    credit_balance = get_credit_balance(region)  # remaining $200 credit plan
    message = build_report(usages, warn_percent,
                           max_items, credit_balance, credit_warn_usd)
    send_telegram_message(bot_token, chat_id, message)`}</CodeBlock>
          <Box variant="p">
            Credentials come from SSM Parameter Store first, falling back to environment variables per value
            (so you can source one from SSM and the other from the environment).
          </Box>
        </Container>

        <Container header={<Header variant="h2">Configuration</Header>}>
          <Table
            columnDefinitions={envColumns}
            items={envVars}
            variant="embedded"
            trackBy="name"
            empty="No environment variables"
          />
        </Container>

        <Container header={<Header variant="h2">IAM permissions</Header>}>
          <ul>
            <li>
              <InlineCode>freetier:GetFreeTierUsage</InlineCode>,{' '}
              <InlineCode>freetier:GetAccountPlanState</InlineCode>
            </li>
            <li>
              <InlineCode>ssm:GetParameter</InlineCode> — scoped to the bot-token and chat-id parameters
            </li>
            <li>
              <InlineCode>kms:Decrypt</InlineCode> — only via the SSM service, for the SecureString token
            </li>
            <li>CloudWatch Logs write access</li>
          </ul>
        </Container>

        <Container header={<Header variant="h2">Run locally</Header>}>
          <CodeBlock>{'pnpm exec serverless invoke local --function budget-alert'}</CodeBlock>
          <Box variant="p">
            Local runs need AWS credentials that can call the Free Tier API and read the SSM parameters (or
            a real bot token and chat id in the environment).
          </Box>
        </Container>
      </SpaceBetween>
    </ContentLayout>
  )
}