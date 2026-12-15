import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Avatar from '@mui/material/Avatar'
import Chip from '@mui/material/Chip'
import InputAdornment from '@mui/material/InputAdornment'
import MenuItem from '@mui/material/MenuItem'
import Pagination from '@mui/material/Pagination'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import TextField from '@mui/material/TextField'
import Search from '@mui/icons-material/Search'
import ChevronRight from '@mui/icons-material/ChevronRight'
import PeopleOutline from '@mui/icons-material/PeopleOutlined'
import { TierChip } from '../../components/common/StatusChip.jsx'
import { EmptyState, ErrorState, ListSkeleton } from '../../components/common/Feedback.jsx'
import { staffApi } from '../../api/index.js'
import { useDebounced, useFetch } from '../../hooks/useFetch.js'
import { formatDateTime, initials, maskMobile } from '../../utils/format.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useConfirm, useToast } from '../../context/FeedbackContext.jsx'

// Customer directory — search, sort, pages
const Customers = () => {
  const [params, setParams] = useSearchParams()
  const urlSearch = params.get('search') || ''
  const [search, setSearch] = useState(urlSearch)
  const [syncedUrl, setSyncedUrl] = useState(urlSearch)
  const [sort, setSort] = useState('recent')
  const [page, setPage] = useState(1)
  const [changingType, setChangingType] = useState('')
  const { staff } = useAuth()
  const confirm = useConfirm()
  const toast = useToast()

  // Upar wale header search se URL badle to box me bhi wahi text
  if (urlSearch !== syncedUrl) {
    setSyncedUrl(urlSearch)
    setSearch(urlSearch)
    setPage(1)
  }
  const query = useDebounced(search.trim())
  const { data, loading, error, reload, setData } = useFetch(() => staffApi.customers({ search: query, sort, page }), [query, sort, page])

  const changeCustomerType = async (customer) => {
    const nextType = customer.customerType === 'admin' ? 'customer' : 'admin'
    const confirmed = await confirm({
      title: nextType === 'admin' ? 'Make this customer an admin?' : 'Remove admin access?',
      message: `${customer.name} will ${nextType === 'admin' ? 'be able to access the admin panel' : 'lose access to the admin panel'}.`,
      confirmText: nextType === 'admin' ? 'Make admin' : 'Remove access',
      danger: nextType === 'customer',
    })
    if (!confirmed) return

    setChangingType(customer._id)
    try {
      const result = await staffApi.updateCustomer(customer._id, { customerType: nextType })
      setData((current) => ({
        ...current,
        items: current.items.map((item) => item._id === customer._id ? { ...item, customerType: result.data.customerType } : item),
      }))
      toast.success(result.message)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setChangingType('')
    }
  }

  const changeSearch = (value) => {
    setSearch(value)
    setPage(1)
    setParams(value ? { search: value } : {}, { replace: true })
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="heading text-4xl sm:text-[2.6rem]">Customer Directory</h1>
          <p className="text-base text-muted">{data ? `${data.total} customer${data.total === 1 ? '' : 's'}` : ' '}</p>
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <TextField
          size="small"
          placeholder="Search by name, mobile or ID..."
          value={search}
          onChange={(e) => changeSearch(e.target.value)}
          autoFocus
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> } }}
        />
        <TextField select size="small" label="Sort" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1) }} sx={{ minWidth: { sm: 200 } }}>
          <MenuItem value="recent">Newest first</MenuItem>
          <MenuItem value="visits">Most visits</MenuItem>
          <MenuItem value="name">Name (A–Z)</MenuItem>
        </TextField>
      </div>

      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data ? (
        <ListSkeleton rows={6} height={72} />
      ) : data?.items.length === 0 ? (
        <EmptyState icon={<PeopleOutline />} title="No customers found" message={query ? 'Try a different search.' : 'New registrations will appear here.'} />
      ) : (
        <div className={`surface overflow-hidden transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {data?.items.map((c) => {
            const isCurrentAdmin = staff?.customerAdmin && String(staff._id) === String(c._id)
            return (
            <div key={c._id} className="flex flex-wrap items-center gap-2 border-b border-brand-50 px-4 py-3 last:border-0 hover:bg-brand-50/60 sm:flex-nowrap sm:gap-3">
              <Link to={`/admin/customers/${c._id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar sx={{ bgcolor: 'primary.light', width: 42, height: 42, fontSize: 15 }}>{initials(c.name)}</Avatar>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate text-base font-medium sm:text-lg">
                    {c.name}
                    <Chip
                      size="small"
                      label={c.customerType === 'admin' ? 'Admin' : 'Customer'}
                      color={c.customerType === 'admin' ? 'warning' : 'default'}
                      variant={c.customerType === 'admin' ? 'filled' : 'outlined'}
                      sx={{ height: 22, fontSize: 11, flexShrink: 0 }}
                    />
                    {!c.isActive && <span className="rounded bg-red-50 px-1.5 text-[11px] text-red-600">Inactive</span>}
                  </p>
                  <p className="truncate text-sm text-muted">{c.customerId} · +91 {maskMobile(c.mobile)}</p>
                </div>
                <div className="hidden text-right sm:block">
                  <TierChip tier={c.tier} />
                  <p className="mt-1 text-sm text-muted">{c.visitsCount} visit{c.visitsCount === 1 ? '' : 's'}</p>
                </div>
                <p className="hidden w-32 text-right text-sm text-muted md:block">Joined {formatDateTime(c.createdAt)}</p>
                <ChevronRight className="text-muted" />
              </Link>
              {staff?.role === 'admin' && (
                <Button
                  size="small"
                  variant={c.customerType === 'admin' ? 'outlined' : 'contained'}
                  color={c.customerType === 'admin' ? 'inherit' : 'primary'}
                  disabled={changingType === c._id || isCurrentAdmin}
                  onClick={() => changeCustomerType(c)}
                  sx={{ flexShrink: 0, minWidth: { xs: 110, sm: 128 }, fontSize: { xs: 11, sm: 12 } }}
                >
                  {changingType === c._id ? <CircularProgress size={18} /> : isCurrentAdmin ? 'Current admin' : c.customerType === 'admin' ? 'Remove admin' : 'Make admin'}
                </Button>
              )}
            </div>
          )})}
        </div>
      )}

      {data?.pages > 1 && (
        <div className="mt-5 flex justify-center">
          <Pagination count={data.pages} page={page} onChange={(_, p) => setPage(p)} color="primary" />
        </div>
      )}
    </div>
  )
}

export default Customers
