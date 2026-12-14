import { Link } from 'react-router-dom'
import AlarmOutlined from '@mui/icons-material/AlarmOutlined'
import WorkspacePremiumOutlined from '@mui/icons-material/WorkspacePremiumOutlined'
import ChevronRight from '@mui/icons-material/ChevronRight'

const LINKS = [
  { to: '/reminders', label: 'Follow-up & Reminders', icon: <AlarmOutlined /> },
  { to: '/loyalty', label: 'Loyalty & Offers', icon: <WorkspacePremiumOutlined /> },
]

// Mobile ke "More" tab ka menu
const More = () => {
  const rowClass = 'flex w-full items-center gap-4 border-b border-brand-50 px-4 py-4 text-left last:border-0 hover:bg-brand-50'

  return (
    <div className="w-full">
      <h1 className="heading mb-5 text-3xl">More</h1>
      <div className="overflow-hidden border-t border-brand-200">
        {LINKS.map((l) => (
          <Link key={l.to} to={l.to} className={rowClass}>
            <span className="text-brand-500">{l.icon}</span>
            <span className="flex-1 font-medium">{l.label}</span>
            <ChevronRight className="text-muted" />
          </Link>
        ))}
      </div>
    </div>
  )
}

export default More
