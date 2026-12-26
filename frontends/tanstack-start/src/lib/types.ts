// API の型は手で書く。API の実装とはつながっていない
export type Faq = { slug: string; title: string; body: string }
export type Status = 'open' | 'answered' | 'closed'
export type Priority = 'low' | 'normal' | 'high'
export type Ticket = {
  id: number
  subject: string
  customerEmail: string
  status: Status
  priority: Priority
  assigneeId: number | null
  createdAt: string
}
export type Message = { id: number; ticketId: number; author: 'customer' | 'staff'; body: string; createdAt: string }
export type User = { id: number; email: string }
export type TicketDetail = Ticket & { messages: Message[] }
export type TicketSearch = { status?: Status; priority?: Priority }

export const statusLabels: Record<Status, string> = { open: '未対応', answered: '回答済み', closed: '完了' }
export const priorityLabels: Record<Priority, string> = { low: '低', normal: '中', high: '高' }
