import { useParams } from 'react-router'

export default function TrackerPage() {
  const { id } = useParams()
  return <p>TrackerPage {id}</p>
}
