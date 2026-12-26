import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, redirect } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { contactAction, Contact } from './routes/contact.tsx'
import { faqLoader, FaqPage } from './routes/faq.tsx'
import { faqsLoader, Faqs } from './routes/faqs.tsx'
import { Layout, Loading, NotFound, RouteError } from './routes/layout.tsx'
import { loginAction, logoutAction, Login } from './routes/login.tsx'
import { staffLoader, Staff } from './routes/staff.tsx'
import { ticketAction, ticketLoader, TicketPage } from './routes/ticket.tsx'
import { ticketsLoader, Tickets } from './routes/tickets.tsx'

const router = createBrowserRouter([
  {
    path: '/',
    Component: Layout,
    HydrateFallback: Loading,
    children: [
      {
        // loader や action が投げたエラーは、ここで表示する
        ErrorBoundary: RouteError,
        children: [
          { index: true, loader: () => redirect('/faqs') },
          { path: 'faqs', loader: faqsLoader, Component: Faqs },
          { path: 'faqs/:slug', loader: faqLoader, Component: FaqPage },
          { path: 'contact', action: contactAction, Component: Contact },
          { path: 'login', action: loginAction, Component: Login },
          { path: 'logout', action: logoutAction },
          {
            id: 'staff',
            loader: staffLoader,
            Component: Staff,
            children: [
              { path: 'tickets', loader: ticketsLoader, Component: Tickets },
              { path: 'tickets/:id', loader: ticketLoader, action: ticketAction, Component: TicketPage },
            ],
          },
          { path: '*', Component: NotFound },
        ],
      },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
