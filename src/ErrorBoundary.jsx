import React from 'react';

// A render failure must not silently replace the entire application with a blank page.
export default class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <main className="app-error" role="alert"><h1>FANGER could not open this page.</h1><p>Please try again. Your locally saved identity and conversations have not been intentionally removed.</p><button type="button" onClick={() => window.location.reload()}>Reload FANGER</button></main>;
    return this.props.children;
  }
}
