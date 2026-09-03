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
    name: 'EC2_DOMAIN',
    default: 'quickrecall-aws.duckdns.org',
    description: 'Public domain that resolves to the instance’s Elastic IP.',
  },
]

const envColumns: TableProps.ColumnDefinition<EnvVar>[] = [
  { id: 'name', header: 'Environment variable', minWidth: 260, cell: (entry) => entry.name },
  { id: 'default', header: 'Default', minWidth: 200, cell: (entry) => entry.default },
  { id: 'description', header: 'Description', cell: (entry) => entry.description },
]

export default function PythonEc2SchedulerPage() {
  return (
    <ContentLayout
      header={
        <Header variant="h1" description="functions/ec2_scheduler/handler.py — Python 3.12 Lambda">
          EC2 Scheduler
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Alert type="info" header="Use case — save cost on a reserved instance">
          Keep the EC2 instance running only during the workday. Two EventBridge schedules call the same
          handler — one starts the instance at 08:00 IST, one stops it at 23:00 IST — so it never idles
          overnight or over the weekend.
        </Alert>

        <Container header={<Header variant="h2">How it works</Header>}>
          <ol>
            <li>
              Two schedules invoke the function with a fixed payload —{' '}
              <InlineCode>{'{ action: start }'}</InlineCode> at{' '}
              <InlineCode>cron(30 2 * * ? *)</InlineCode> (08:00 IST) and{' '}
              <InlineCode>{'{ action: stop }'}</InlineCode> at{' '}
              <InlineCode>cron(30 17 * * ? *)</InlineCode> (23:00 IST).
            </li>
            <li>
              <InlineCode>resolve_instance_id(ec2, domain)</InlineCode> resolves the configured domain to
              its current IP and finds the matching instance with{' '}
              <InlineCode>ec2:DescribeInstances</InlineCode>.
            </li>
            <li>
              The Elastic IP stays associated with the instance while stopped, so the lookup works in either
              state without any stored instance id.
            </li>
            <li>
              The handler then calls <InlineCode>start_instances</InlineCode> or{' '}
              <InlineCode>stop_instances</InlineCode> and rejects any unknown action.
            </li>
          </ol>
        </Container>

        <Container header={<Header variant="h2">Key code</Header>}>
          <CodeBlock>{`def handle(event, context):
    action = event.get("action")               # "start" | "stop"
    instance_id = resolve_instance_id(ec2, domain)

    if action == "start":
        ec2.start_instances(InstanceIds=[instance_id])
    else:
        ec2.stop_instances(InstanceIds=[instance_id])

def resolve_instance_id(ec2_client, domain):
    ip = socket.gethostbyname(domain)          # domain -> current Elastic IP
    response = ec2_client.describe_instances(
        Filters=[{"Name": "ip-address", "Values": [ip]}])
    return instances[0]["InstanceId"]          # expected exactly one match`}</CodeBlock>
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
              <InlineCode>ec2:DescribeInstances</InlineCode>,{' '}
              <InlineCode>ec2:StartInstances</InlineCode>, <InlineCode>ec2:StopInstances</InlineCode> — the
              resource is left open because the instance id is resolved at runtime from the Elastic IP
            </li>
            <li>CloudWatch Logs write access</li>
          </ul>
        </Container>

        <Container header={<Header variant="h2">Run locally</Header>}>
          <CodeBlock>{'pnpm exec serverless invoke local --function ec2-scheduler --data \'{"action":"start"}\''}</CodeBlock>
          <Box variant="p">
            Pass an explicit action in the event payload, since the deployed schedule would otherwise supply
            it.
          </Box>
        </Container>
      </SpaceBetween>
    </ContentLayout>
  )
}