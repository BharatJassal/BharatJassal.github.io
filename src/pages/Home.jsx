import Nav from '../components/Nav.jsx';
import Hero from '../components/Hero.jsx';
import WorkHead from '../components/WorkHead.jsx';
import Engine from '../components/Engine.jsx';
import Work from '../components/Work.jsx';
import About from '../components/About.jsx';
import NextPage from '../components/NextPage.jsx';
import Contact from '../components/Contact.jsx';

// The home page carries the figures and the motion. Long-form detail lives on /experience/.
export default function Home() {
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Nav page="home" />
      <main id="main">
        <Hero />
        <div id="work">
          <WorkHead />
          <Engine />
          <Work />
        </div>
        <About />
        <NextPage />
      </main>
      <Contact />
    </>
  );
}
