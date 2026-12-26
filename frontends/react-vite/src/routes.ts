import { index, layout, route, type RouteConfig } from '@react-router/dev/routes'

export default [
  index('routes/home.tsx'),
  route('faqs', 'routes/faqs.tsx'),
  route('faqs/:slug', 'routes/faq.tsx'),
  route('contact', 'routes/contact.tsx'),
  route('login', 'routes/login.tsx'),
  route('logout', 'routes/logout.tsx'),
  layout('routes/staff.tsx', [route('tickets', 'routes/tickets.tsx'), route('tickets/:id', 'routes/ticket.tsx')]),
  route('*', 'routes/not-found.tsx'),
] satisfies RouteConfig
