import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = { children: ReactNode; failure?: ReactNode }
type State = { failed: boolean }

export function PageLoadingFallback() {
  return <section className="pageLoadStatus" role="status" aria-live="polite">
    <span className="pageLoadSpinner" aria-hidden="true"/>
    <p>正在加载页面…</p>
  </section>
}

export class PageLoadBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // The fallback deliberately avoids exposing implementation details to learners.
  }

  render() {
    if (!this.state.failed) return this.props.children
    if (this.props.failure !== undefined) return this.props.failure
    return <section className="pageLoadStatus" role="alert">
      <h1>页面暂时无法加载</h1>
      <p>请重新加载页面后再试。已保存的学习进度不会被清除。</p>
      <button type="button" onClick={() => window.location.reload()}>重新加载页面</button>
    </section>
  }
}
