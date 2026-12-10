import { ErrorMessage, Field } from '../../components/ui.jsx'

export function SearchTools({ table, label, children }) {
  return <form className="panel mb-4 flex flex-wrap items-end gap-3" onSubmit={table.search} key={table.params.toString()}><div className="min-w-40 flex-1"><Field id="q" label={label} type="search" maxLength={100} defaultValue={table.params.get('q') || ''} /></div>{children}<button className="btn">Search</button></form>
}

export function Pagination({ page, pages, go }) {
  return pages > 1 && <nav aria-label="Result pages" className="mt-5 flex flex-wrap items-center gap-3"><button className="btn btn-light" disabled={page <= 1} onClick={() => go(page - 1)}>Previous</button><span className="text-sm">{page} of {pages}</span><button className="btn btn-light" disabled={page >= pages} onClick={() => go(page + 1)}>Next</button></nav>
}

export function FormStatus({ status }) {
  return <><ErrorMessage error={status.error} />{status.success && <p role="status" className="text-sm text-pine">Saved successfully.</p>}</>
}
