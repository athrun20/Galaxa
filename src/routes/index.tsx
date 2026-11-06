import { createFileRoute } from "@tanstack/react-router"
import { GalaxaCabinet } from "@/components/GalaxaCabinet"

export const Route = createFileRoute("/")({ component: Home })

function Home() {
  return <GalaxaCabinet />
}
