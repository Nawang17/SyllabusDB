import { createFileRoute } from '@tanstack/react-router'
import { lazy } from 'react'
import ClientPage from '../components/ClientPage'
import { seo } from '../lib/seo'

const Page = lazy(() => import('../pages/Admin/AdminCollegesPage.jsx'))
export const Route = createFileRoute('/admin_/colleges')({
  head: () => seo('Manage colleges', 'Manage colleges on SyllabusDB.', '/admin/colleges', true),
  component: () => <ClientPage page={Page} />,
})
