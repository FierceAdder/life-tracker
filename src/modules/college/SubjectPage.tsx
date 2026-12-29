import { useParams } from 'react-router'

export default function SubjectPage() {
  const { id } = useParams()
  return <p>SubjectPage {id}</p>
}
