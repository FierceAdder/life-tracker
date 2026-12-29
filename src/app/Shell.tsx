import { Outlet } from 'react-router'

export default function Shell() {
  return (
    <>
      <p>Shell</p>
      <main><Outlet /></main>
    </>
  )
}
