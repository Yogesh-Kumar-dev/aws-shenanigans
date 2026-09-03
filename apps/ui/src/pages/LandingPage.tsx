import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import Container from '@cloudscape-design/components/container'
import SpaceBetween from '@cloudscape-design/components/space-between'
import Box from '@cloudscape-design/components/box'
import Cards, { type CardsProps } from '@cloudscape-design/components/cards'
import RouterButton from '../components/RouterButton'
import RouterLink from '../components/RouterLink'

interface ExploreCard {
  title: string
  description: string
  href: string
}

const exploreCards: ExploreCard[] = [
  {
    title: 'Dashboard',
    description: 'A quick glance at every deployed function and the trigger that runs it.',
    href: '/dashboard',
  },
  {
    title: 'Node — Tasks CRUD API',
    description: 'HTTP API backed by Lambda and DynamoDB, with an interactive Swagger UI at /docs.',
    href: '/node',
  },
  {
    title: 'Python — Budget Alert',
    description: 'Every day at 08:00 IST a Lambda reads AWS Free Tier usage and posts a summary to Telegram.',
    href: '/python/budget-alert',
  },
  {
    title: 'Python — EC2 Scheduler',
    description: 'A Lambda starts and stops a reserved EC2 instance on a daily schedule to cut idle-hour cost.',
    href: '/python/ec2-scheduler',
  },
]

const cardDefinition: CardsProps.CardDefinition<ExploreCard> = {
  header: (item) => (
    <RouterLink href={item.href} fontSize="heading-m">
      {item.title}
    </RouterLink>
  ),
  sections: [{ id: 'description', content: (item) => <Box variant="p">{item.description}</Box> }],
}

export default function LandingPage() {
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="A multi-runtime AWS Serverless playground — Python and Node.js Lambdas deployed with the Serverless Framework."
        >
          AWS Automation
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container>
          <SpaceBetween size="s">
            <Box variant="p">
              This app is built on the Cloudscape Design System. Use the navigation on the left to explore
              the services — how each Lambda is wired to a scheduled (EventBridge) or HTTP trigger, the use
              it serves, and the configuration it needs.
            </Box>
            <RouterButton variant="primary" href="/dashboard">
              Open dashboard
            </RouterButton>
          </SpaceBetween>
        </Container>

        <Cards
          variant="full-page"
          cardsPerRow={[{ cards: 2 }]}
          items={exploreCards}
          trackBy="href"
          cardDefinition={cardDefinition}
        />
      </SpaceBetween>
    </ContentLayout>
  )
}