import { useState } from 'react'
import * as L from 'lucide-react'

/* Bản đang làm nằm trên Google Drive: hồ sơ chỉ giữ tên và link, không tải file lên web (chỉ bản final mới tải lên). */
export const isHttpUrl = (s) => /^https?:\/\/\S+\.\S+/i.test(String(s || '').trim())
const iconOf = (url) => (/\/folders\//.test(url) ? L.Folder : /\/document\//.test(url) ? L.FileText : /\/spreadsheets\//.test(url) ? L.Table : L.Link2)

export function DriveLinks({ links }) {
  return (links || []).filter((x) => isHttpUrl(x.url)).map((x) => {
    const Ico = iconOf(x.url)
    return (
      <a key={x.url} className="drive-link" href={x.url} target="_blank" rel="noopener noreferrer" title={`Mở trên Google Drive: ${x.name || x.url}`} onClick={(e) => e.stopPropagation()}>
        <Ico size={14} /><span>{x.name || x.url}</span>
      </a>
    )
  })
}

export function DriveInput({ value, onChange }) {
  const list = value || []
  const [url, setUrl] = useState('')
  const [name, setName] = useState('')
  const ok = isHttpUrl(url) && !list.some((x) => x.url === url.trim())
  const add = () => { if (!ok) return; onChange([...list, { name: name.trim() || 'Bản trên Google Drive', url: url.trim() }]); setUrl(''); setName('') }
  const onKey = (e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }
  return (
    <div className="drive-input">
      {list.map((x, i) => (
        <div key={i} className="drive-row">
          <DriveLinks links={[x]} />
          <button type="button" className="iconbtn" title="Gỡ link" aria-label="Gỡ link" onClick={() => onChange(list.filter((_, j) => j !== i))}><L.X size={14} /></button>
        </div>
      ))}
      <div className="drive-add">
        <input className="input sm" placeholder="Dán link Google Drive / Docs" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={onKey} />
        <input className="input sm" placeholder="Tên bản đang làm" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={onKey} />
        <button type="button" className="btn sm" disabled={!ok} onClick={add}><L.Plus size={14} />Gắn link</button>
      </div>
    </div>
  )
}
