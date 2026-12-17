import { createFileRoute, Link } from "@tanstack/react-router"

export const Route = createFileRoute("/privacy")({
  component: Privacy,
})

function Privacy() {
  return (
    <main className="page">
      <article className="legal">
        <h1>GALAXA</h1>
        <h2>Privacy</h2>
        <p>GALAXA is a game you play in the browser. It does not ask you to sign in.</p>
        <h2>What stays on this device</h2>
        <ul>
          <li>High scores, and the three initials you enter for them</li>
          <li>Whether you play with one ship or two</li>
          <li>Whether sound and music are on or off</li>
          <li>Whether Auto Fire is on or off</li>
          <li>Which first-time tips you have already seen</li>
        </ul>
        <p>That information is saved in this browser, on this device. It is not sent to a server. Clearing the browser data for this site deletes it.</p>
        <h2>What this game does not do</h2>
        <ul>
          <li>No account</li>
          <li>No ads</li>
          <li>No sale or sharing of personal information</li>
          <li>No camera, microphone, or location</li>
        </ul>
        <p>Pictures and music load from this same site so the game can run. That is not tied to your name.</p>
        <p>If you tap Share after a game, your device&apos;s own share menu opens with your score. The game sends nothing; you choose whether and where to share it.</p>
        <Link to="/" className="pxbtn pxbtn-start">
          Back to the game
        </Link>
      </article>
    </main>
  )
}
