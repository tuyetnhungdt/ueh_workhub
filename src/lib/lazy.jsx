import { lazy, Suspense } from 'react'

const Loading = () => <div className="empty" role="status" style={{ padding: 40 }}>Đang tải…</div>

/* Tách màn hình thành file riêng, chỉ tải khi mở tới. name = tên export (bỏ trống = default) */
export function lazyPart(load, name = 'default') {
  const C = lazy(() => load().then((m) => ({ default: m[name] })))
  return function LazyPart(props) {
    return <Suspense fallback={<Loading />}><C {...props} /></Suspense>
  }
}
