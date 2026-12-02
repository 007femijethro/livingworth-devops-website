// @ts-nocheck
import ProjectsCenter from './ProjectsCenter';
import {applyPageSeo} from './seo';
import {sessionRestoreAction} from './session-restore';
import QuizCompletion,{QuizCountdownControl} from './QuizCompletion';
import IntakePromotion, {naira,useIntakeOffer} from './IntakePromotion';
import {StudentAccountBadge,StudentDirectorySummary,StudentAccountDetails,StudentScoreDetails,StudentClassActivityDetails} from './StudentRecordDetails';
import QuizScheduleEditor, {QuizScheduleFields, QuizScheduleStatus} from './QuizSchedule';
import {scheduleInstant,scheduleInput} from './quiz-schedule-time';
import { BrandLogo } from './Theme';
import ActivitySessionGate from './ActivitySessionGate';
import QuizLifelineLimits, {LifelineLimitsFields,quizLifelineLimits} from './QuizLifelineLimits';
import LearningCalendar from './LearningCalendar';
import AboutHelp from './AboutHelp';
import BiometricSettings from './BiometricSettings';
import { rememberedEmail, rememberEmail, savedBiometric, biometricAvailability, loginWithBiometric, forgetBiometric } from './biometric-login';
import './biometric-login.css';
import ContinueLearning from './ContinueLearning';
import WeekGuide from './WeekGuide';
import { orderedMaterials } from './week-guide';
import { resumeLearningWeek } from './continue-learning';
import ProgrammeProgress from './ProgrammeProgress';
import useLearningFocus from './useLearningFocus';
import PushSettings, { PushLifecycle } from './PushSettings';
import { stopPhonePush } from './push-client';
import { ProfileAvatar, ProfilePictureWelcome } from './ProfilePicture';
import AdminSettings from './AdminSettings';
import { useAcademySettings } from './AcademySettingsContext';
import { classSessionStatus } from './class-schedule';
import WeekActivityPrompt from './WeekActivityPrompt';
import { socketOrigin, isNative } from './mobile';
import { UploadSlots } from './AssignmentFiles';
import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import AssignmentReview, { RubricField } from './AssignmentReview';
import AssignmentCard, { SubmissionFiles } from './AssignmentCard';
import AssignmentsCenter from './AssignmentsCenter';
import ModernHome from './ModernHome';
import PortalShell from './PortalShell';
import { AdminProfileRequests, StudentProfileEditor } from './ProfileChanges';

async function api(path, options = {}) {
  const token = localStorage.getItem("lw_token");
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    },
  });
  const raw = await response.text();
  let data = {};
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    data = {};
  }
  if (!response.ok) {
    if (response.status === 401 && (
      data.message?.startsWith("Your student session has expired") ||
      data.message?.startsWith("Your account has been expelled") ||
      data.message?.startsWith("Your student account is no longer active")
    )) {
      localStorage.removeItem("lw_token");
      window.dispatchEvent(new CustomEvent("lw-session-expired", { detail: data.message }));
    }
    throw Object.assign(new Error(data.message || "Something went wrong."), {status:response.status});
  }
  if (options.method && options.method !== 'GET' && /assignment|submission|learning/.test(path)) window.dispatchEvent(new Event('lw-assignments-changed'));
  return data;
}

const demoStudents = [
  {
    id: 101,
    fullName: "Demo Student One",
    email: "student1@example.invalid",
    phone: "Not provided",
    experienceLevel: "Beginner",
    learningGoal: "Build cloud deployment and automation skills.",
    status: "pending",
  },
  {
    id: 102,
    fullName: "Demo Student Two",
    email: "student2@example.invalid",
    phone: "Not provided",
    experienceLevel: "Intermediate",
    learningGoal: "Move into a DevOps engineering role.",
    status: "pending",
  },
  {
    id: 103,
    fullName: "Demo Student Three",
    email: "student3@example.invalid",
    phone: "Not provided",
    experienceLevel: "Beginner",
    learningGoal: "Learn Linux, AWS and CI/CD through practical projects.",
    status: "approved",
  },
];

const Logo = () => (
  <a className="brand" href="#home">
    <BrandLogo alt="Livingworth Academy" />
  </a>
);

const portalItems = {
  admin: ["Overview", "Calendar", "Applications", "Profile requests", "Students", "Certificates", "Leaderboard", "Mentors", "Stories", "Announcements", "Learning", "Class Activity", "Assignments", "Projects", "Attendance", "Live class", "Live quiz", "Settings", "Security", "About & Help"],
  mentor: ["Overview", "Calendar", "Students", "Certificates", "Leaderboard", "Stories", "Announcements", "Learning", "Class Activity", "Assignments", "Projects", "Attendance", "Live class", "Live quiz", "Security", "About & Help"],
  student: ["Overview", "Calendar", "Notifications", "My stories", "Announcements", "Programme", "Learning", "Class Activity", "Assignments", "Projects", "Certificates", "Leaderboard", "Attendance", "Live class", "Live quiz", "Security", "About & Help"],
};

const portalIcons = {
  Overview: "⌂", Calendar: "▦", Applications: "◎", Students: "♙", Certificates: "◇", Leaderboard: "↗", Mentors: "♟",
  Stories: "✦", "My stories": "✦", Announcements: "◉", Programme: "▦", Learning: "▤", Assignments: "✓", Projects: "▣",
  Attendance: "◷", "Live class": "●", "Live quiz": "⚡", "Class Activity": "✎", Notifications: "◌", Settings: "⚙", Security: "⌾",
  Profile: "♙", "Profile requests": "◫",
};

function sectionSlug(section) {
  return section.toLowerCase().replaceAll(" ", "-");
}

function usePortalSection(role, initialSection) {
  const sections = portalItems[role] || [];
  const fromPath = () => {
    const prefix = `/portal/${role}/`;
    if (!window.location.pathname.startsWith(prefix)) return initialSection;
    const slug = window.location.pathname.slice(prefix.length);
    return sections.find((section) => sectionSlug(section) === slug) || initialSection;
  };
  const [active, setActiveState] = useState(fromPath);
  const select = (section, replace = false) => {
    if (!sections.includes(section)) return;
    const path = `/portal/${role}/${sectionSlug(section)}`;
    window.history[replace ? "replaceState" : "pushState"]({ section }, "", path);
    setActiveState(section);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  useEffect(() => {
    const expectedPrefix = `/portal/${role}/`;
    if (!window.location.pathname.startsWith(expectedPrefix)) select(initialSection, true);
    const backOrForward = () => setActiveState(fromPath());
    window.addEventListener("popstate", backOrForward);
    return () => window.removeEventListener("popstate", backOrForward);
  }, [role]);
  return [active, select];
}

function Header({ navigate }) {
  return (
    <header className="nav">
      <Logo />
      <nav>
        <a href="#curriculum">Curriculum</a>
        <a href="#experience">How it works</a>
        <a href="#schedule">Schedule</a>
        <a href="#projects">Projects</a>
      </nav>
      <div className="nav-actions">
        <button className="text-btn verify-header-button" onClick={() => navigate("verify-certificate")}>Verify certificate</button>
        <button className="text-btn" onClick={() => navigate("student-login")}>
          <span className="login-label-full">Portal login</span>
          <span className="login-label-short">Login</span>
        </button>
        <button className="button primary" onClick={() => navigate("register")}>
          Apply now
        </button>
      </div>
    </header>
  );
}

function LegacyHome({ navigate }) {
  const [stories, setStories] = useState([]);
  useEffect(() => { api("/stories").then(setStories).catch(() => {}); }, []);
  const modules = [
    [
      "01",
      "DevOps & SDLC",
      "Understand DevOps culture, software delivery, Agile, Scrum, HLD vs LLD, Jira workflows, stories and epics.",
    ],
    [
      "02",
      "Linux & Shell",
      "Work confidently in Linux, manage files and permissions, troubleshoot services and automate tasks with Bash.",
    ],
    [
      "03",
      "Git & GitHub",
      "Use professional branching, commits, pull requests, code reviews and collaborative source-control workflows.",
    ],
    [
      "04",
      "AWS & Cloud",
      "Launch EC2 instances, configure networking and security, use AWS CLI and deploy applications to the cloud.",
    ],
    [
      "05",
      "Ansible & Terraform",
      "Automate configuration with playbooks and build repeatable cloud infrastructure using Infrastructure as Code.",
    ],
    [
      "06",
      "Docker & Containers",
      "Build images, run containers, manage volumes and networks, and Dockerize real frontend and backend applications.",
    ],
    [
      "07",
      "Kubernetes",
      "Deploy scalable workloads with Pods, Deployments, Services, ConfigMaps, Secrets and Ingress.",
    ],
    [
      "08",
      "CI/CD & Observability",
      "Create Jenkins and GitHub Actions pipelines; monitor systems with Prometheus and Grafana.",
    ],
  ];
  const projects = [
    [
      "Cloud foundation",
      "Launch and secure an AWS EC2 Linux server, then document the environment.",
    ],
    [
      "Automation",
      "Write shell scripts, an Ansible playbook and Terraform configuration for repeatable infrastructure.",
    ],
    [
      "Container delivery",
      "Dockerize a full-stack application and publish the images through a clean GitHub workflow.",
    ],
    [
      "Kubernetes platform",
      "Deploy an application with Services and Ingress, then capture monitoring evidence.",
    ],
    [
      "End-to-end capstone",
      "Build a complete CI/CD path from Git commit to cloud deployment, monitoring and project presentation.",
    ],
  ];
  return (
    <>
      <Header navigate={navigate} />
      <main className="academy-home">
        <section className="hero" id="home">
          <div>
            <p className="eyebrow">4-month live DevOps engineering programme</p>
            <h1>
              Don’t just learn it.
              <br />
              <em>Build it.</em>
            </h1>
            <p className="lead">
              Go from curious beginner to confident practitioner with live
              teaching, guided troubleshooting and portfolio projects based on
              real engineering work.
            </p>
            <div className="actions">
              <button
                className="button gold"
                onClick={() => navigate("register")}
              >
                Apply for the next cohort
              </button>
              <a className="button light" href="#curriculum">
                Explore the roadmap
              </a>
            </div>
            <div className="trust">
              <span>✓ Three sessions per week</span>
              <span>✓ Live mentor support</span>
              <span>✓ Portfolio-ready projects</span>
            </div>
          </div>
          <div className="hero-art learning-preview">
            <div className="hero-card">
              <small>YOUR NEXT CHAPTER STARTS HERE</small>
              <strong>Code → Cloud → Career</strong>
              <div>
                <span>Linux</span>
                <span>AWS</span>
                <span>Docker</span>
                <span>K8s</span>
              </div>
            </div>
            <div className="path-preview">
              <p className="path-caption">4 months. Real engineering skills.</p>
              <ol>
                <li><span>01</span><div><strong>Build your foundation</strong><small>Linux · Shell scripting · Git</small></div></li>
                <li><span>02</span><div><strong>Automate & deploy</strong><small>AWS · Terraform · Docker</small></div></li>
                <li><span>03</span><div><strong>Deliver with confidence</strong><small>Kubernetes · CI/CD · Monitoring</small></div></li>
              </ol>
              <div className="path-footer"><span>Live classes + guided practice</span><a href="#curriculum">Explore the curriculum ↗</a></div>
            </div>
          </div>
        </section>
        <section className="outcome-band" aria-label="Programme details">
          <article>
            <strong>4 Months</strong>
            <span>Programme duration</span>
          </article>
          <article>
            <strong>Physical / Online</strong>
            <span>Choose how to attend</span>
          </article>
          <article>
            <strong>Weekday / Weekend</strong>
            <span><b>Weekdays:</b> Mon, Wed, Fri<br /><b>Weekends:</b> Fri, Sat, Sun</span>
          </article>
          <article>
            <strong>7 pm – 9 pm</strong>
            <span>Class time (WAT)</span>
          </article>
        </section>
        <section className="devops-strip">
          <span>LINUX</span>
          <span>GIT</span>
          <span>AWS</span>
          <span>ANSIBLE</span>
          <span>TERRAFORM</span>
          <span>DOCKER</span>
          <span>KUBERNETES</span>
          <span>JENKINS</span>
          <span>GRAFANA</span>
        </section>
        <section className="visual-feature">
          <div>
            <p className="eyebrow">From code to production</p>
            <h2>See the complete delivery system—not isolated tools.</h2>
            <p>
              Learn how source control, automation, containers, orchestration,
              pipelines, cloud infrastructure and monitoring work together in a
              real DevOps environment.
            </p>
          </div>
          <img
            src="/devops-delivery-workflow.jpg"
            alt="Visual representation of a DevOps delivery workflow from source code through cloud deployment and monitoring"
          />
        </section>
        <section className="intro" id="experience">
          <p className="eyebrow">The Livingworth approach</p>
          <h2>
            Watch it. Understand it.
            <br />
            Build it yourself.
          </h2>
          <p>
            Pre-recorded lessons introduce each concept. Live sessions focus on
            clear explanations, practical demonstrations, questions,
            troubleshooting and the kind of mistakes engineers meet in real
            environments.
          </p>
          <div className="experience-grid">
            <article>
              <b>01</b>
              <h3>Prepare</h3>
              <p>
                Watch the lesson and review the class objectives before the live
                session.
              </p>
            </article>
            <article>
              <b>02</b>
              <h3>Practise live</h3>
              <p>
                Follow demonstrations, ask questions and troubleshoot alongside
                your instructor.
              </p>
            </article>
            <article>
              <b>03</b>
              <h3>Prove the skill</h3>
              <p>
                Complete assignments, maintain GitHub evidence and receive
                project feedback.
              </p>
            </article>
          </div>
        </section>
        <section className="curriculum" id="curriculum">
          <div className="section-head">
            <div>
              <p className="eyebrow">Beginner to intermediate</p>
              <h2>Your DevOps roadmap</h2>
            </div>
            <p className="section-copy">
              A deliberate progression from delivery fundamentals to cloud
              automation, containers, orchestration, pipelines and
              observability.
            </p>
          </div>
          <div className="module-grid">
            {modules.map((m) => (
              <article key={m[0]}>
                <b>{m[0]}</b>
                <div>
                  <h3>{m[1]}</h3>
                  <p>{m[2]}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
        <section className="schedule" id="schedule">
          <div>
            <p className="eyebrow">Cohort rhythm</p>
            <h2>Choose the schedule that works for you.</h2>
            <p>
              Attend physically or online. Choose a weekday or weekend cohort;
              each session runs from 7:00–9:00 p.m. WAT.
            </p>
            <ul>
              <li>Laptop: 8GB RAM minimum, 16GB preferred</li>
              <li>Reliable internet, Gmail and GitHub account</li>
              <li>VS Code, Git, Docker, terminal/WSL or Linux VM</li>
              <li>AWS free-tier and Docker Hub accounts</li>
            </ul>
          </div>
          <div className="week">
            <article>
              <b>WEEKDAYS</b>
              <h3>Monday · Wednesday · Friday</h3>
              <p>Physical or online · 7:00–9:00 p.m. WAT</p>
            </article>
            <article>
              <b>WEEKENDS</b>
              <h3>Friday · Saturday · Sunday</h3>
              <p>Physical or online · 7:00–9:00 p.m. WAT</p>
            </article>
          </div>
        </section>
        <section className="mentor">
          <img
            src="/devops-mentor-lab.jpg"
            alt="DevOps mentor guiding learners during a practical technology session"
          />
          <div>
            <p className="eyebrow">Meet your mentor</p>
            <h2>Guidance grounded in real DevOps work.</h2>
            <span className="mentor-name">Jethro F.M</span>
            <span className="mentor-role">
              Lead DevOps Mentor · Managing Director
            </span>
            <p>
              The programme is led with practical engineering experience, simple
              explanations and live troubleshooting. Students learn not only
              which commands to run, but how to reason through failures,
              communicate technical decisions and deliver reliable systems.
            </p>
            <div className="mentor-points">
              <span>Cloud & infrastructure</span>
              <span>CI/CD & automation</span>
              <span>Containers & orchestration</span>
              <span>Production troubleshooting</span>
            </div>
          </div>
        </section>
        <section className="projects" id="projects">
          <p className="eyebrow">Evidence, not just theory</p>
          <h2>Projects you can explain, defend and demonstrate.</h2>
          <div className="project-list">
            {projects.map((p, i) => (
              <article key={p[0]}>
                <span>0{i + 1}</span>
                <div>
                  <h3>{p[0]}</h3>
                  <p>{p[1]}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
        <section className="expectations">
          <div>
            <p className="eyebrow">Built for committed learners</p>
            <h2>What success requires</h2>
          </div>
          <div className="expectation-grid">
            <p>
              <b>Show up.</b> Attendance, punctuality and active participation
              are essential.
            </p>
            <p>
              <b>Practise outside class.</b> DevOps becomes real through
              repetition and independent troubleshooting.
            </p>
            <p>
              <b>Submit your work.</b> Assignments, GitHub evidence and the
              final project are part of completion.
            </p>
            <p>
              <b>Stay accountable.</b> Learners missing more than half of the
              programme may be removed.
            </p>
          </div>
        </section>
        {stories.length > 0 && <section className="home-stories" id="student-stories">
          <div className="section-head">
            <div><p className="eyebrow">Student voices</p><h2>Built here. Told by our learners.</h2></div>
            <p className="section-copy">Real testimonies, success stories and learning journeys from the Livingworth Academy community.</p>
          </div>
          <div className="home-story-grid">
            {stories.slice(0, 6).map((story) => <article key={story.id} className={story.featured ? "featured" : ""}>
              <span>{story.storyType.replaceAll("_", " ")}</span>
              <h3>{story.title}</h3>
              <p>“{story.content}”</p>
              <footer><b>{story.studentName}</b><small>Livingworth Academy student</small></footer>
            </article>)}
          </div>
        </section>}
        <section className="career">
          <p className="eyebrow">Beyond the tools</p>
          <h2>Finish ready to tell your engineering story.</h2>
          <p>
            The final phase covers networking, project presentation, GitHub
            portfolio improvement, interview preparation and explaining
            technical decisions with confidence.
          </p>
          <button className="button gold" onClick={() => navigate("register")}>
            Start your application
          </button>
        </section>
        <section className="cta">
          <Logo />
          <h2>Build your DevOps future.</h2>
          <p>
            Join a practical academy where every concept leads to something you
            can create.
          </p>
          <button className="button gold" onClick={() => navigate("register")}>
            Apply to Livingworth Academy
          </button>
        </section>
      </main>
      <footer className="footer">
        <Logo />
        <div>
          <a href="#curriculum">Curriculum</a>
          <button onClick={() => navigate("student-login")}>
            Student portal
          </button>
          <button onClick={() => navigate("staff-login")}>Staff portal</button>
        </div>
        <p>© {new Date().getFullYear()} Livingworth Academy.</p>
      </footer>
    </>
  );
}

function Home({ navigate }) {
  const [stories, setStories] = useState([]);
  useEffect(() => { api('/stories').then(setStories).catch(() => {}); }, []);
  return <ModernHome navigate={navigate} stories={stories} />;
}

function AuthLayout({ title, subtitle, children, navigate }) {
  return (
    <main className="auth-page">
      <section className="auth-brand">
        <Logo />
        <div>
          <p className="eyebrow">Livingworth Academy Portal</p>
          <h1>
            Learn with purpose.
            <br />
            <em>Grow with confidence.</em>
          </h1>
        </div>
        <button className="back" onClick={() => navigate("home")}>
          ← Return to website
        </button>
      </section>
      <section className="auth-panel">
        <div className="auth-box">
          <h2>{title}</h2>
          <p>{subtitle}</p>
          {children}
        </div>
      </section>
    </main>
  );
}

function PasswordInput({ name, autoComplete, minLength, required = true, placeholder = "" }) {
  const [visible, setVisible] = useState(false);
  return <span className="password-input"><input name={name} type={visible ? "text" : "password"} autoComplete={autoComplete} minLength={minLength} required={required} placeholder={placeholder} /><button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide password" : "Show password"}>{visible ? "Hide" : "Show"}</button></span>;
}

function Login({ portal, navigate, onLogin, notice = "" }) {
  const [message, setMessage] = useState(notice);
  const [email, setEmail] = useState(() => rememberedEmail(portal));
  const [remember, setRemember] = useState(true);
  const [biometric, setBiometric] = useState({available:false,label:'biometrics'});
  const [saved, setSaved] = useState(savedBiometric);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setEmail(rememberedEmail(portal)); setSaved(savedBiometric()); setRemember(true); void biometricAvailability().then(setBiometric); }, [portal]);
  async function biometricSignIn() {
    setBusy(true);setMessage('Confirm your identity on your phone…');
    try { const data=await loginWithBiometric(); localStorage.setItem('lw_token',data.token); onLogin(data.user); }
    catch(error) { if ([401,403].includes(error.status)) { await forgetBiometric().catch(()=>{});setSaved(savedBiometric());setMessage('Saved sign-in has expired or changed. Please use your password and enable it again.'); } else setMessage('Biometric sign-in was not completed. Try again or use your password.'); }
    finally {setBusy(false)}
  }
  function openOfflineDemo() {
    const user = {
      id: "demo-admin",
      fullName: "Livingworth Administrator",
      email: "admin@livingworthacademy.com",
      role: "admin",
      status: "approved",
      demo: true,
    };
    localStorage.setItem("lw_demo_admin", "true");
    onLogin(user);
  }
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("Signing in…");
    try {
      const data = await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          ...Object.fromEntries(new FormData(e.currentTarget)),
          portal,
        }),
      });
      rememberEmail(portal, data.user.email, remember);
      localStorage.setItem("lw_token", data.token);
      onLogin(data.user);
    } catch (err) {
      setMessage(
        `${err.message} ${import.meta.env.DEV && portal === "staff" ? "You can still open the offline admin preview below." : ""}`,
      );
    } finally { setBusy(false); }
  }
  const titles = {
    staff: "Staff login",
    student: "Welcome back",
  };
  const subtitles = {
    staff: "For mentors and administrators. We will open the correct portal automatically.",
    student: "Continue your Livingworth learning journey.",
  };
  return (
    <AuthLayout
      navigate={navigate}
      title={titles[portal]}
      subtitle={subtitles[portal]}
    >
      <div className="portal-switcher">
        <button
          className={portal === "student" ? "active" : ""}
          onClick={() => navigate("student-login")}
        >
          Student
        </button>
        <button
          className={portal === "staff" ? "active" : ""}
          onClick={() => navigate("staff-login")}
        >
          Staff
        </button>
      </div>
      <form className="form" onSubmit={submit}>
        <label>
          Email address
          <input name="email" type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required disabled={busy} />
        </label>
        <label>
          Password
          <PasswordInput name="password" autoComplete="current-password" />
        </label>
        <button type="button" className="forgot-link" onClick={() => navigate("forgot-password")}>Forgot password?</button>
        <label className="remember-email"><input type="checkbox" checked={remember} onChange={event=>{setRemember(event.target.checked);if(!event.target.checked)rememberEmail(portal,'',false)}}/> Remember my email on this device</label>
        <button className="button primary full" disabled={busy}>
          Sign in to {portal} portal
        </button>
        <p className="form-message">{message}</p>
      </form>
      {biometric.available && saved?.portal===portal && saved.email.toLowerCase()===email.trim().toLowerCase() && <button type="button" className="button biometric-login-button" disabled={busy} onClick={biometricSignIn}>Sign in with {biometric.label}</button>}
      {isNative && <p className="biometric-signin-help">Enable biometric sign-in under Security after signing in with your password.</p>}
      {import.meta.env.DEV && portal === "staff" && (
        <div className="offline-box">
          <b>Backend unavailable?</b>
          <p>
            Open a browser-only preview of the admin portal. Demo approvals stay
            on this device and do not change the real database.
          </p>
          <button className="button offline full" onClick={openOfflineDemo}>
            Open offline admin preview
          </button>
        </div>
      )}
      <div className="switch">
        {portal === "student" && (
          <>
            New student?{" "}
            <button onClick={() => navigate("register")}>Register here</button>
          </>
        )}
      </div>
    </AuthLayout>
  );
}

function ForgotPassword({ navigate }) {
  const [message, setMessage] = useState("");
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setMessage("Sending reset link…");
    try { const data = await api("/auth/forgot-password", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) }); setMessage(data.message); form.reset(); }
    catch (error) { setMessage(error.message); }
  }
  return <AuthLayout navigate={navigate} title="Reset your password" subtitle="We will email you a secure link that expires after 30 minutes."><form className="form" onSubmit={submit}><label>Email address<input name="email" type="email" autoComplete="email" required /></label><button className="button primary full">Send reset link</button><p className="form-message success">{message}</p></form><p className="switch"><button onClick={() => navigate("student-login")}>Return to sign in</button></p></AuthLayout>;
}

function ResetPassword({ navigate, token }) {
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  async function submit(event) {
    event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget));
    if (values.password !== values.confirmPassword) { setMessage("Passwords do not match."); return; }
    try { const data = await api("/auth/reset-password", { method: "POST", body: JSON.stringify({ token, password: values.password }) }); setMessage(data.message); setDone(true); }
    catch (error) { setMessage(error.message); }
  }
  return <AuthLayout navigate={navigate} title="Create a new password" subtitle="Choose a password containing at least eight characters."><form className="form" onSubmit={submit}><label>New password<PasswordInput name="password" autoComplete="new-password" minLength="8" /></label><label>Confirm new password<PasswordInput name="confirmPassword" autoComplete="new-password" minLength="8" /></label><button className="button primary full" disabled={done}>{done ? "Password changed" : "Save new password"}</button><p className={`form-message ${done ? "success" : ""}`}>{message}</p></form>{done && <p className="switch"><button onClick={() => navigate("student-login")}>Continue to sign in</button></p>}</AuthLayout>;
}

function Register({ navigate }) {
  const offer = useIntakeOffer();
  const [learningMode, setLearningMode] = useState("");
  const academy = useAcademySettings();
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const [applicant, setApplicant] = useState(null);
  const [country, setCountry] = useState("Nigeria");
  const courses = ["DevOps Engineering"];
  async function submit(e) {
    e.preventDefault();
    if (submitting) return;
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (values.country === "Other") values.country = values.otherCountry;
    if (values.password !== values.confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    setMessage("Submitting…");
    try {
      const data = await api("/auth/register", {
        method: "POST",
        body: JSON.stringify(values),
      });
      setMessage(data.message);
      setApplicant({ firstName: values.firstName, email: values.email, emailSent: data.emailSent, cohort: data.cohort, fee:data.fee, learningMode:data.learningMode });
      form.reset();
      setCountry("Nigeria");
      setDone(true);
    } catch (err) {
      setMessage(err.message);
    } finally { setSubmitting(false); }
  }
  if (done) {
    return (
      <AuthLayout
        navigate={navigate}
        title="Application received"
        subtitle="Your Livingworth Academy application has been submitted successfully."
      >
        <section className="application-success">
          <span className="success-mark" aria-hidden="true">✓</span>
          <h2>Thank you, {applicant?.firstName}.</h2>
          <p>
            {applicant?.emailSent
              ? <>We sent your confirmation to <strong>{applicant.email}</strong>. </>
              : <>Your application was saved for <strong>{applicant?.email}</strong>. </>}
            Your Cohort {applicant?.cohort} application is now awaiting administrator review.
          </p>
          <p><strong>{applicant?.learningMode}</strong> · Course fee: {applicant?.fee == null ? "Contact the academy for current fees" : naira(applicant.fee)}. This is an application confirmation, not a payment receipt.</p>
          <div className="success-next">
            <b>What happens next?</b>
            <ol>
              <li>An administrator reviews your application.</li>
              <li>You receive an email when a decision is made.</li>
              <li>After approval, sign in using the password you created.</li>
            </ol>
          </div>
          <button className="button primary full" onClick={() => navigate("student-login")}>
            Go to student sign in
          </button>
          <button className="text-btn" onClick={() => navigate("home")}>
            Return to homepage
          </button>
        </section>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout
      navigate={navigate}
      title={`Apply for Cohort ${academy.applicationCohort}`}
      subtitle="Complete the application below. We will review it before activating your student portal."
    >
      <section className="intake-intro" aria-label="About this intake"><span className="status approved">Applications open · Cohort {academy.applicationCohort}</span><h2>Your next step into DevOps</h2><p>Learn through live classes, practical labs and mentor feedback. Tell us about yourself below; beginners and career changers are welcome.</p><ul><li>Four months of practical learning</li><li>Physical or online learning options</li><li>Application → review → approval → student portal access</li></ul><p>Applying does not guarantee admission. We will contact you after reviewing your application. Your application will be assigned to <strong>Cohort {academy.applicationCohort}</strong>.</p></section>
      <IntakePromotion compact/>
      <form className="form two application-form" onSubmit={submit}>
        <div className="form-section wide">
          <span>01</span>
          <div>
            <h3>Personal information</h3>
            <p>Tell us how to identify and contact you.</p>
          </div>
        </div>
        <label>
          First Name <b>*</b>
          <input name="firstName" autoComplete="given-name" required />
        </label>
        <label>
          Last Name <b>*</b>
          <input name="lastName" autoComplete="family-name" required />
        </label>
        <label>
          Email Address <b>*</b>
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Phone Number <small>(WhatsApp preferred)</small> <b>*</b>
          <input name="phone" type="tel" autoComplete="tel" required />
        </label>
        <fieldset className="wide choice-field">
          <legend>
            Gender <b>*</b>
          </legend>
          {["Male", "Female", "Prefer not to say"].map((x) => (
            <label key={x}>
              <input type="radio" name="gender" value={x} required />
              {x}
            </label>
          ))}
        </fieldset>
        <label>
          Country <b>*</b>
          <select
            name="country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            required
          >
            {[
              "Nigeria",
              "UK",
              "United States",
              "Ghana",
              "Kenya",
              "Canada",
              "Other",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {country === "Other" && (
          <label>
            Specify Country <b>*</b>
            <input name="otherCountry" required />
          </label>
        )}
        <label className={country === "Other" ? "wide" : ""}>
          State/City <b>*</b>
          <input name="stateCity" required />
          <small>
            Enter “Other” if you are based outside Nigeria and your location is
            not listed.
          </small>
        </label>
        <div className="form-section wide">
          <span>02</span>
          <div>
            <h3>Education and experience</h3>
            <p>Help us understand your current stage.</p>
          </div>
        </div>
        <label>
          Current Employment/Study Status <b>*</b>
          <select name="employmentStatus" defaultValue="" required>
            <option value="" disabled>
              Select your status
            </option>
            {[
              "Student",
              "Graduate",
              "NYSC Corper",
              "Working Professional (Employed)",
              "Self Employed",
              "Unemployed",
              "Other",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Educational Level <b>*</b>
          <select name="educationalLevel" defaultValue="" required>
            <option value="" disabled>
              Select your level
            </option>
            {[
              "High School",
              "Degree",
              "Masters",
              "HND",
              "Diploma",
              "OND",
              "MPhil / PhD",
              "NCE",
              "Other",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <fieldset className="wide choice-field">
          <legend>
            Do you have any prior tech experience? <b>*</b>
          </legend>
          {[
            "Yes, I already have some experience",
            "No, I’m completely new to tech",
            "A little, but I want to deepen my knowledge",
          ].map((x) => (
            <label key={x}>
              <input type="radio" name="techExperience" value={x} required />
              {x}
            </label>
          ))}
        </fieldset>
        <div className="form-section wide">
          <span>03</span>
          <div>
            <h3>Course preference</h3>
            <p>Choose the learning format that suits you.</p>
          </div>
        </div>
        <label className="wide">
          Which course would you like to apply for? <b>*</b>
          <select name="courseChoice" defaultValue="" required>
            <option value="" disabled>
              Select a course
            </option>
            {courses.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <fieldset className="wide choice-field">
          <legend>
            Preferred Mode of Learning <b>*</b>
            <small>Select the option that best fits your schedule.</small>
          </legend>
          {[
            "Online",
            "Physical (In-person)",
            "Hybrid (Mix of online & physical)",
          ].map((x) => (
            <label key={x}>
              <input type="radio" name="learningMode" value={x} checked={learningMode===x} onChange={()=>setLearningMode(x)} required />
              {x}
            </label>
          ))}
        </fieldset>
        {learningMode && academy.applicationCohort==='C' && <p className="wide selected-intake-fee" role="status"><strong>{learningMode}</strong> · {offer.offerActive ? `Course fee: ${naira(learningMode==='Online'?offer.onlineFee:offer.physicalFee)}` : "Contact the academy for current fees"}. {offer.offerActive && `Offer closes ${offer.closingLabel}.`} Payment instructions will be provided by the academy.</p>}
        <div className="form-section wide">
          <span>04</span>
          <div>
            <h3>Student portal access</h3>
            <p>
              Create the password you will use after your application is
              approved.
            </p>
          </div>
        </div>
        <label>
          Password <b>*</b>
          <PasswordInput name="password" minLength="8" autoComplete="new-password" />
        </label>
        <label>
          Confirm Password <b>*</b>
          <PasswordInput name="confirmPassword" minLength="8" autoComplete="new-password" />
        </label>
        <label className="wide terms-check">
          <input name="termsAccepted" type="checkbox" required />
          <span>
            By submitting this form, you confirm that you have read and accepted
            Livingworth Academy’s{" "}
            <a
              href="/terms-and-conditions.html"
              target="_blank"
              rel="noreferrer"
            >
              Terms and Conditions
            </a>
            . <b>*</b>
          </span>
        </label>
        <button className="button primary full wide" disabled={done || submitting}>
          {submitting ? "Submitting…" : done ? "Application submitted" : `Submit Cohort ${academy.applicationCohort} application`}
        </button>
        <p className={`form-message wide ${done ? "success" : ""}`}>
          {message}
        </p>
      </form>
      <p className="switch">
        Already registered?{" "}
        <button onClick={() => navigate("student-login")}>Sign in</button>
      </p>
    </AuthLayout>
  );
}

function Sidebar({ role, user, active, onSelect, logout, unreadAnnouncements = 0, forceSecurity = false }) {
  const [assignmentCount, setAssignmentCount] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => {
    if (forceSecurity || localStorage.getItem('lw_demo_admin')) return;
    let mounted = true;
    let fetching = false;
    async function refresh() {
      if (fetching || document.hidden) return;
      fetching = true;
      try { const data = await api('/assignments/pending-count'); if (mounted) setAssignmentCount(data.count); }
      catch { /* Retain the last known count during a temporary connection failure. */ }
      finally { fetching = false; }
    }
    refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener('lw-assignments-changed', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { mounted = false; clearInterval(timer); window.removeEventListener('lw-assignments-changed', refresh); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [role, active, forceSecurity]);
  const items = forceSecurity ? ["Security"] : portalItems[role];
  return (
    <aside className={`sidebar portal-sidebar ${mobileOpen ? "mobile-open" : ""}`} aria-label={`${role} portal navigation`}>
      <div className="portal-brand"><Logo /><button className="portal-menu-toggle" aria-label="Toggle portal menu" aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)}>☰</button></div>
      <div className="portal-account"><span className="avatar">{user?.fullName?.[0]}</span><div><strong>{user?.fullName}</strong><small>{role} workspace</small></div></div>
      <nav aria-label="Portal sections" onClick={() => setMobileOpen(false)}>
        {items.map((item) => (
          <button
            key={item}
            className={active === item ? "active" : ""}
            aria-current={active === item ? "page" : undefined}
            onClick={() => onSelect(item)}
          >
            <i aria-hidden="true">{portalIcons[item] || "·"}</i><span>{item}</span>{item === "Announcements" && unreadAnnouncements > 0 && <b className="nav-count">{unreadAnnouncements}</b>}
            {item === 'Assignments' && assignmentCount > 0 && <b className="nav-count" aria-label={`${assignmentCount} ${role === 'student' ? 'assignments to submit or correct' : 'submissions awaiting review'}`} title={role === 'student' ? 'Assignments to submit or correct' : 'Submissions awaiting review'}>{assignmentCount}</b>}
          </button>
        ))}
      </nav>
      <button className="text-btn logout" onClick={logout}>
        Log out
      </button>
    </aside>
  );
}

function dateInputValue(date) {
  return new Date(date).toISOString().slice(0, 10);
}
function latestClassDate() {
  const date = new Date();
  while (![1, 3, 5].includes(date.getDay())) date.setDate(date.getDate() - 1);
  return dateInputValue(date);
}
function displayDate(value) {
  const datePart = value instanceof Date
    ? value.toISOString().slice(0, 10)
    : String(value ?? "").slice(0, 10);
  const date = new Date(`${datePart}T12:00:00`);
  if (!datePart || Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function reportDefaultRange() {
  const to = new Date();
  const from = new Date(to);
  from.setDate(to.getDate() - 30);
  return { from: dateInputValue(from), to: dateInputValue(to) };
}

function AttendanceReports({ onDaily }) {
  const defaults = reportDefaultRange();
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [studentId, setStudentId] = useState("");
  const [status, setStatus] = useState("");
  const [report, setReport] = useState({ records: [], students: [], summary: { total: 0, present: 0, late: 0, absent: 0, excused: 0, not_recorded: 0 } });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  function setQuickRange(kind) {
    const end = new Date();
    const start = new Date(end);
    if (kind === "week") start.setDate(end.getDate() - ((end.getDay() + 6) % 7));
    else if (kind === "month") start.setDate(end.getDate() - 30);
    setFrom(kind === "all" ? "1970-01-01" : dateInputValue(start));
    setTo(dateInputValue(end));
  }
  async function load() {
    setLoading(true);
    setMessage("");
    try {
      const params = new URLSearchParams({ from, to });
      if (studentId) params.set("studentId", studentId);
      if (status) params.set("status", status);
      setReport(await api(`/staff/attendance/report?${params}`));
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, [studentId, status, from, to]);
  async function exportReport() {
    try {
      const params = new URLSearchParams({ from, to });
      if (studentId) params.set("studentId", studentId);
      if (status) params.set("status", status);
      const response = await fetch(`/api/staff/attendance/export?${params}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("lw_token")}` },
      });
      if (!response.ok) throw new Error("Could not export attendance.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `livingworth-attendance-${from}-to-${to}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) { setMessage(error.message); }
  }
  const selectedName = report.students.find((student) => String(student.studentId) === String(studentId))?.fullName;
  return (
    <>
      <div className="attendance-view-tabs">
        <button onClick={onDaily}>Daily register</button><button className="active">Reports & warnings</button>
      </div>
      <div className="attendance-head report-heading">
        <div><p className="eyebrow">Attendance intelligence</p><h2>Reports & warnings</h2><p>Review performance and identify learners who need follow-up.</p></div>
        <button className="button light-border" onClick={exportReport}>Export CSV</button>
      </div>
      <div className="report-presets"><span>Quick summary</span><button onClick={() => setQuickRange("week")}>This week</button><button onClick={() => setQuickRange("month")}>Last 30 days</button><button onClick={() => setQuickRange("all")}>All time</button></div>
      <form className="report-filters" onSubmit={(event) => { event.preventDefault(); load(); }}>
        <label>From<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} required /></label>
        <label>To<input type="date" value={to} onChange={(event) => setTo(event.target.value)} required /></label>
        <label>Student<select value={studentId} onChange={(event) => setStudentId(event.target.value)}><option value="">All students</option>{report.students.map((student) => <option key={student.studentId} value={student.studentId}>{student.fullName}</option>)}</select></label>
        <label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option>{[["present", "Present"], ["late", "Late"], ["absent", "Absent"], ["excused", "Excused"], ["not_recorded", "Attendance not recorded"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <button className="button primary">Apply filters</button>
      </form>
      <p className="form-message">{loading ? "Loading report…" : message}</p>
      <div className="report-metrics">
        {[["Sessions", report.summary.total], ["Present", report.summary.present], ["Late", report.summary.late], ["Absent", report.summary.absent], ["Excused", report.summary.excused], ["Not recorded", report.summary.not_recorded]].map(([label, value]) => <article key={label}><span>{label}</span><strong>{value}</strong></article>)}
      </div>
      {!studentId && <div className="learner-attendance-list">
        {report.students.map((student) => (
          <article key={student.studentId} className={student.warning || (student.counted > 0 && student.percentage < 75) ? "needs-attention" : ""}>
            <div className="attendance-person"><ProfileAvatar user={student} className="student-avatar"/><div><strong>{student.fullName}</strong><small>{student.email}</small></div></div>
            <div className="attendance-breakdown"><span>{student.present} present</span><span>{student.late} late</span><span>{student.absent} absent</span><span>{student.excused} excused</span><span>{student.notRecorded} not recorded</span></div>
            <strong className={`attendance-percentage ${student.counted > 0 && student.percentage < 75 ? "low" : ""}`}>{student.percentage}%</strong>
            <div className="attendance-flags">{student.warning && <b>Missed Mon & Wed</b>}{student.counted > 0 && student.percentage < 75 && <b>Below 75%</b>}</div>
            <button className="profile-button" onClick={() => setStudentId(String(student.studentId))}>View history</button>
          </article>
        ))}
      </div>}
      {studentId && <div className="individual-history"><div className="history-title"><div><p className="eyebrow">Individual history</p><h3>{selectedName || "Selected learner"}</h3></div><button className="text-btn" onClick={() => setStudentId("")}>View all students</button></div>{report.records.length ? report.records.map((record, index) => <article key={`${record.studentId}-${record.sessionDate}-${index}`}><div><strong>{displayDate(record.sessionDate)}</strong><small>{record.note || "No note"}</small></div><span className={`attendance-status ${record.status}`}>{record.status === "not_recorded" ? "Attendance not recorded" : record.status}</span></article>) : <div className="empty">No attendance records match these filters.</div>}</div>}
    </>
  );
}

function AttendanceCenter({ mode, demo = false }) {
  const staff = mode === "staff";
  const canMark = staff || mode === "rep";
  const attendanceLoadId = useRef(0);
  const [date, setDate] = useState(latestClassDate()),
    [records, setRecords] = useState([]),
    [summary, setSummary] = useState({ attended: 0, total: 0, percentage: 0 }),
    [message, setMessage] = useState(""),
    [saving, setSaving] = useState(false),
    [view, setView] = useState("daily");
  async function load(selectedDate = date, selectedView = view, selectedMode = mode) {
    const requestId = ++attendanceLoadId.current;
    if (demo) {
      if (requestId === attendanceLoadId.current) setMessage("Connect the backend to use the attendance register.");
      return;
    }
    setMessage("Loading attendance…");
    try {
      const canManage = selectedMode === "staff" || selectedMode === "rep";
      const isMyAttendance = selectedMode === "rep" && selectedView === "mine";
      const endpoint = canManage && !isMyAttendance
        ? `/staff/attendance?date=${selectedDate}`
        : "/student/attendance";
      const data = await api(endpoint);
      if (requestId !== attendanceLoadId.current) return;
      const nextRecords = Array.isArray(data.records) ? data.records : [];
      setRecords(nextRecords);
      if (data.summary && typeof data.summary === "object") setSummary(data.summary);
      setMessage("");
    } catch (e) {
      if (requestId !== attendanceLoadId.current) return;
      setRecords([]);
      setMessage(e.message || "Unable to load attendance.");
    }
  }
  useEffect(() => {
    load(date, view, mode);
    return () => { attendanceLoadId.current += 1; };
  }, [mode, demo, view]);
  function update(studentId, field, value) {
    setRecords((current) =>
      current.map((record) =>
        record.studentId === studentId ? { ...record, [field]: value } : record,
      ),
    );
  }
  function markEveryone(status) {
    setRecords((current) => current.map((record) => ({ ...record, status })));
  }
  async function save() {
    const selected = records
      .filter((record) => record.status)
      .map(({ studentId, status, note }) => ({ studentId, status, note }));
    if (!selected.length) {
      setMessage("Mark at least one student before saving.");
      return;
    }
    setSaving(true);
    try {
      const data = await api("/staff/attendance", {
        method: "PUT",
        body: JSON.stringify({ date, records: selected }),
      });
      setMessage(data.message);
      await load(date, view, mode);
    } catch (e) {
      setMessage(e.message);
    } finally {
      setSaving(false);
    }
  }
  if (staff && view === "reports") return <section className="attendance"><AttendanceReports onDaily={() => setView("daily")} /></section>;
  if (canMark && view !== "mine")
    return (
      <section className="attendance">
        {staff && <div className="attendance-view-tabs"><button className="active">Daily register</button><button onClick={() => setView("reports")}>Reports & warnings</button></div>}
        {mode === "rep" && <div className="attendance-view-tabs"><button className="active">Mark attendance</button><button onClick={() => setView("mine")}>My attendance</button></div>}
        <div className="attendance-head">
          <div>
            <p className="eyebrow">{mode === "rep" ? "Class representative" : "Class register"}</p>
            <h2>Mark attendance</h2>
            <p>Sessions run every Monday, Wednesday and Friday.</p>
          </div>
          <label>
            Session date
            <input
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                load(e.target.value, view, mode);
              }}
            />
          </label>
        </div>
        <p className="form-message">{message}</p>
        <div className="attendance-key">
          <span className="present">Present</span>
          <span className="late">Late</span>
          <span className="absent">Absent</span>
          <span className="excused">Excused</span>
        </div>
        {records.length > 0 && <div className="attendance-bulk"><span>Bulk actions</span><button onClick={() => markEveryone("present")}>Mark everyone present</button><button onClick={() => markEveryone("absent")}>Mark everyone absent</button><button onClick={() => markEveryone("")}>Clear selections</button></div>}
        <div className="attendance-list">
          {records.length === 0 ? (
            <div className="empty">
              No approved students found for this register.
            </div>
          ) : (
            records.map((record) => (
              <article key={record.studentId}>
                <div className="attendance-person">
                  <span className="student-avatar">{record.fullName[0]}</span>
                  <div>
                    <strong>{record.fullName}</strong>
                    <small>{record.email}</small>
                  </div>
                </div>
                <div className="attendance-options">
                  {["present", "late", "absent", "excused"].map((status) => (
                    <button
                      key={status}
                      className={
                        record.status === status ? `selected ${status}` : ""
                      }
                      onClick={() => update(record.studentId, "status", status)}
                    >
                      {status}
                    </button>
                  ))}
                </div>
                <input
                  className="attendance-note"
                  placeholder="Optional note"
                  value={record.note || ""}
                  onChange={(e) =>
                    update(record.studentId, "note", e.target.value)
                  }
                />
              </article>
            ))
          )}
        </div>
        {records.length > 0 && (
          <div className="attendance-save">
            <span>
              {records.filter((r) => r.status).length} of {records.length}{" "}
              marked
            </span>
            <button className="button primary" disabled={saving} onClick={save}>
              {saving ? "Saving…" : "Save attendance"}
            </button>
          </div>
        )}
      </section>
    );
  return (
    <section className="attendance">
      {mode === "rep" && <div className="attendance-view-tabs"><button onClick={() => setView("daily")}>Mark attendance</button><button className="active">My attendance</button></div>}
      <div className="attendance-head">
        <div>
          <p className="eyebrow">My attendance</p>
          <h2>{summary.percentage}% attendance</h2>
          <p>
            {summary.attended} of {summary.total} counted sessions attended.
            Excused sessions are not counted against you.
            {summary.notRecorded > 0 && ` ${summary.notRecorded} held session${summary.notRecorded === 1 ? " has" : "s have"} attendance not recorded.`}
          </p>
        </div>
        <div className="attendance-score">{summary.percentage}%</div>
      </div>
      <p className="form-message">{message}</p>
      <div className="attendance-history">
        {records.length === 0 ? (
          <div className="empty">
            Your attendance history will appear after your first marked session.
          </div>
        ) : (
          records.map((record) => (
            <article key={record.sessionDate}>
              <div>
                <strong>{displayDate(record.sessionDate)}</strong>
                {record.note && <small>{record.note}</small>}
              </div>
              <span className={`attendance-status ${record.status}`}>
                {record.status === "not_recorded" ? "Attendance not recorded" : record.status}
              </span>
            </article>
          ))
        )}
      </div>
    </section>
  );
}

function submissionLabel(status) {
  if (status === "submitted" || status === "needs_correction") return "Awaiting final result";
  if (status === "completed") return "Final result";
  return status ? status.replaceAll("_", " ") : "Not started";
}

function youtubeThumbnail(url = "") {
  try {
    const parsed = new URL(url);
    let id = parsed.hostname.includes("youtu.be") ? parsed.pathname.slice(1) : parsed.searchParams.get("v");
    if (!id && parsed.pathname.includes("/shorts/")) id = parsed.pathname.split("/shorts/")[1]?.split("/")[0];
    if (!id && parsed.pathname.includes("/embed/")) id = parsed.pathname.split("/embed/")[1]?.split("/")[0];
    return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : "";
  } catch { return ""; }
}

function MaterialFields({ initialType = "link", material = null, resourceRequired = true }) {
  const [type, setType] = useState(initialType);
  return <>
    <label>Type<select name="materialType" value={type} onChange={(event) => setType(event.target.value)}><option value="note">Lesson note</option><option value="link">Resource link</option><option value="video">YouTube video</option>{material?.materialType === "file" && <option value="file">Uploaded file</option>}</select></label>
    {type === "note" ? <label>Lesson note<textarea name="lessonContent" rows="10" defaultValue={material?.lessonContent || ""} placeholder="Write or paste the complete lesson note here…" required /></label> : <label>{type === "video" ? "YouTube URL" : "Resource URL"}<input name="resourceUrl" type="url" defaultValue={material?.resourceUrl || ""} placeholder={type === "video" ? "https://youtube.com/watch?v=…" : "https://…"} required={resourceRequired} /></label>}
  </>;
}

function StudentMaterial({ material, onProgress }) {
  const destination = useLearningFocus("material", material.id);
  function markOpened() {
    if ((material.progressStatus || "not_started") === "not_started") onProgress(material.id, "in_progress");
  }
  const content = material.materialType === "note"
    ? <details className="student-lesson-note" onToggle={(event) => { if (event.currentTarget.open) markOpened(); }}><summary><span><small>Lesson note</small><b>{material.title}</b></span><strong>View lesson note</strong></summary><div className="student-lesson-content"><AssignmentMarkdown>{material.lessonContent}</AssignmentMarkdown></div></details>
    : <a className={youtubeThumbnail(material.resourceUrl) ? "video-material" : ""} href={material.resourceUrl} target="_blank" rel="noreferrer" onClick={markOpened}>{youtubeThumbnail(material.resourceUrl) ? <img src={youtubeThumbnail(material.resourceUrl)} alt="" /> : <b>{material.materialType === "video" ? "▶" : "↗"}</b>}<span>{material.title}<small>{material.originalName || material.materialType}</small></span></a>;
  return <div {...destination} className={`material-with-progress learning-destination ${material.progressStatus}`}>{content}<label>My progress<select value={material.progressStatus || "not_started"} onChange={(event) => onProgress(material.id, event.target.value)}><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="done">Done</option></select></label></div>;
}

function LearningCenter({ mode, demo = false }) {
  const requestedWeekFocused = useRef(false);
  const staff = mode === "staff";
  const [modules, setModules] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [materialProgress, setMaterialProgress] = useState([]);
  const [progress, setProgress] = useState({ completed: 0, total: 0, percentage: 0 });
  const [message, setMessage] = useState("");
  const [selectedModule, setSelectedModule] = useState(null);
  const [editing, setEditing] = useState("");
  const [view, setView] = useState("modules");
  const [progressMaterial, setProgressMaterial] = useState("");
  const [progressWeek, setProgressWeek] = useState("");
  const [progressStatus, setProgressStatus] = useState("");
  const [progressSearch, setProgressSearch] = useState("");
  async function load() {
    if (demo) { setMessage("Connect the backend to manage learning content."); return; }
    try {
      const data = await api(staff ? "/staff/learning" : "/student/learning");
      setModules(data.modules || []);
      setSubmissions(data.submissions || []);
      setMaterialProgress(data.materialProgress || []);
      if (data.progress) setProgress(data.progress);
      setMessage("");
    } catch (error) { setMessage(error.message); }
  }
  useEffect(() => { load(); }, [mode, demo]);
  useEffect(() => {
    if (staff || requestedWeekFocused.current) return;
    const week = Number(new URLSearchParams(window.location.search).get('week')) || resumeLearningWeek(modules)?.weekNumber;
    if (!week || new URLSearchParams(window.location.search).has('material')) return;
    const frame = requestAnimationFrame(() => { const card = document.getElementById(`learning-week-${week}`); if (card) { requestedWeekFocused.current = true; card.scrollIntoView({block:'start'}); card.focus({preventScroll:true}); } });
    return () => cancelAnimationFrame(frame);
  }, [staff, modules]);
  async function createModule(event) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const values = Object.fromEntries(new FormData(form));
      const data = await api("/staff/learning/modules", { method: "POST", body: JSON.stringify({ ...values, published: values.published === "on" }) });
      setMessage(data.message); form.reset(); load();
    } catch (error) { setMessage(error.message); }
  }
  async function togglePublished(module) {
    try {
      const data = await api(`/staff/learning/modules/${module.id}`, { method: "PATCH", body: JSON.stringify({ published: !module.published }) });
      setMessage(data.message); load();
    } catch (error) { setMessage(error.message); }
  }
  async function toggleMaterialVisibility(material) {
    try {
      const data = await api(`/staff/learning/materials/${material.id}/visibility`, { method: "PATCH", body: JSON.stringify({ visible: !material.visible }) });
      setMessage(data.message); load();
    } catch (error) { setMessage(error.message); }
  }
  async function saveEdit(event, path) {
    event.preventDefault();
    try {
      const data = await api(path, { method: "PATCH", body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) });
      setMessage(data.message); setEditing(""); load();
    } catch (error) { setMessage(error.message); }
  }
  async function move(entity, items, index, direction) {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= items.length) return;
    const ids = items.map((item) => item.id);
    [ids[index], ids[nextIndex]] = [ids[nextIndex], ids[index]];
    try {
      const data = await api("/staff/learning/order", { method: "PATCH", body: JSON.stringify({ entity, ids }) });
      setMessage(data.message); load();
    } catch (error) { setMessage(error.message); }
  }
  async function deleteMaterial(material) {
    if (!window.confirm(`Delete “${material.title}”? Students will no longer be able to access it.`)) return;
    try {
      const data = await api(`/staff/learning/materials/${material.id}`, { method: "DELETE" });
      setMessage(data.message); setEditing(""); load();
    } catch (error) { setMessage(error.message); }
  }
  async function addMaterial(event, moduleId) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const response = await fetch(`/api/staff/learning/modules/${moduleId}/materials`, {
        method: "POST", headers: { Authorization: `Bearer ${localStorage.getItem("lw_token")}` }, body: new FormData(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not add material.");
      setMessage(data.message); form.reset(); load();
    } catch (error) { setMessage(error.message); }
  }
  async function addAssignment(event, moduleId) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const data = await api(`/staff/learning/modules/${moduleId}/assignments`, { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      setMessage(data.message); form.reset(); load();
    } catch (error) { setMessage(error.message); }
  }
  async function submitAssignment(event, assignmentId) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const data = await api(`/student/assignments/${assignmentId}/submission`, { method: "PUT", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      setMessage(data.message); load();
    } catch (error) { setMessage(error.message); }
  }
  async function updateMaterialProgress(materialId, status) {
    try {
      const data = await api(`/student/learning/materials/${materialId}/progress`, { method: "PUT", body: JSON.stringify({ status }) });
      setMessage(data.message); load();
    } catch (error) { setMessage(error.message); }
  }
  const progressMaterials = [...new Map(materialProgress.map((item) => [item.materialId, item])).values()]
    .sort((left, right) => Number(left.weekNumber) - Number(right.weekNumber) || left.materialTitle.localeCompare(right.materialTitle));
  const progressWeeks = [...new Set(materialProgress.map((item) => Number(item.weekNumber)))].sort((a, b) => a - b);
  const progressTerm = progressSearch.trim().toLowerCase();
  const filteredMaterialProgress = materialProgress.filter((item) =>
    (!progressMaterial || String(item.materialId) === progressMaterial)
    && (!progressWeek || String(item.weekNumber) === progressWeek)
    && (!progressStatus || item.status === progressStatus)
    && (!progressTerm || `${item.studentName} ${item.email}`.toLowerCase().includes(progressTerm))
  );
  function clearProgressFilters() {
    setProgressMaterial(""); setProgressWeek(""); setProgressStatus(""); setProgressSearch("");
  }
  if (staff) return (
    <section className="learning-center">
      <div className="learning-head"><div><p className="eyebrow">Course workspace</p><h2>Learning & assignments</h2><p>Build the weekly programme, publish resources and review student work.</p></div><div className="learning-tabs"><button className={view === "modules" ? "active" : ""} onClick={() => setView("modules")}>Modules</button><button className={view === "progress" ? "active" : ""} onClick={() => setView("progress")}>Material progress</button><button className={view === "submissions" ? "active" : ""} onClick={() => setView("submissions")}>Submissions ({submissions.filter((item) => item.status === "submitted").length})</button></div></div>
      <p className="form-message success">{message}</p>
      {view === "modules" && <div className="learning-staff-grid">
        <form className="learning-form" onSubmit={createModule}><h3>Create weekly module</h3><label>Week number<input name="weekNumber" type="number" min="1" max="52" required /></label><label>Module title<input name="title" required /></label><label>Summary<textarea name="summary" rows="4" /></label><label className="inline-check"><input name="published" type="checkbox" /> Publish immediately</label><button className="button primary">Create module</button></form>
        <div className="module-admin-list">{modules.length === 0 ? <div className="empty">No modules created yet.</div> : modules.map((module, moduleIndex) => <article key={module.id} className={selectedModule === module.id ? "open" : ""}>
          <div className="module-row"><span>Week {module.weekNumber}</span><div><h3>{module.title}</h3><p>{module.summary || "No summary yet."}</p></div><b className={`publish-state ${module.published ? "published" : "draft"}`}>{module.published ? "Published" : "Draft"}</b><div className="content-actions"><button title="Move module up" disabled={moduleIndex === 0} onClick={() => move("modules", modules, moduleIndex, -1)}>↑</button><button title="Move module down" disabled={moduleIndex === modules.length - 1} onClick={() => move("modules", modules, moduleIndex, 1)}>↓</button><button className="profile-button" onClick={() => setSelectedModule(selectedModule === module.id ? null : module.id)}>{selectedModule === module.id ? "Close" : "Manage"}</button></div></div>
          {selectedModule === module.id && <div className="module-editor">
            <form className="edit-module-form" onSubmit={(event) => saveEdit(event, `/staff/learning/modules/${module.id}`)}><h4>Edit module details</h4><label>Week number<input name="weekNumber" type="number" min="1" max="52" defaultValue={module.weekNumber} required /></label><label>Module title<input name="title" defaultValue={module.title} required /></label><label>Summary<textarea name="summary" rows="3" defaultValue={module.summary || ""} /></label><button className="button light-border">Save module changes</button></form>
            <div className="module-resources"><h4>Current learning materials ({module.materials.length})</h4>{module.materials.length === 0 && <small>No learning materials yet.</small>}{module.materials.map((material, index) => <div className={`editable-content ${material.visible ? "" : "material-hidden"}`} key={material.id}>{editing === `material-${material.id}` ? <form onSubmit={(event) => saveEdit(event, `/staff/learning/materials/${material.id}`)}><label>Title<input name="title" defaultValue={material.title} required /></label><MaterialFields initialType={material.materialType} material={material} /><div className="edit-buttons"><button className="button light-border">Save</button><button type="button" onClick={() => setEditing("")}>Cancel</button></div></form> : <><div><b>{material.title}</b><small>{material.materialType === "note" ? `${material.lessonContent?.slice(0, 80)}${material.lessonContent?.length > 80 ? "…" : ""}` : material.materialType}</small><span className={`material-visibility ${material.visible ? "visible" : "hidden"}`}>{material.visible ? "Visible to students" : "Hidden from students"}</span></div><div className="content-actions"><button aria-label={`Move ${material.title} up`} disabled={index === 0} onClick={() => move("materials", module.materials, index, -1)}>↑</button><button aria-label={`Move ${material.title} down`} disabled={index === module.materials.length - 1} onClick={() => move("materials", module.materials, index, 1)}>↓</button><button className={`material-eye ${material.visible ? "visible" : "hidden"}`} aria-label={material.visible ? `Hide ${material.title} from students` : `Show ${material.title} to students`} title={material.visible ? "Hide from students" : "Show to students"} onClick={() => toggleMaterialVisibility(material)}><span aria-hidden="true">👁</span></button><button onClick={() => setEditing(`material-${material.id}`)}>Edit</button><button className="delete-content" onClick={() => deleteMaterial(material)}>Delete</button></div></>}</div>)}</div>
            <div className="module-resources"><h4>Current assignments</h4>{module.assignments.length === 0 && <small>No assignments yet.</small>}{module.assignments.map((assignment, index) => <div className="editable-content" key={assignment.id}>{editing === `assignment-${assignment.id}` ? <form onSubmit={(event) => saveEdit(event, `/staff/learning/assignments/${assignment.id}`)}><label>Title<input name="title" defaultValue={assignment.title} required /></label><AssignmentInstructions defaultValue={assignment.instructions} /><UploadSlots defaultValue={assignment.uploadSlots || []} />{assignment.assignmentType !== "manual" && <RubricField rubric={assignment.rubric} />}<label>Deadline<input name="dueAt" type="datetime-local" defaultValue={new Date(assignment.dueAt).toISOString().slice(0, 16)} required /></label><label>Maximum score<input name="maxScore" type="number" min="1" max="1000" defaultValue={assignment.maxScore} required /></label><div className="edit-buttons"><button className="button light-border">Save</button><button type="button" onClick={() => setEditing("")}>Cancel</button></div></form> : <><div><b>{assignment.title}</b><small>Due {new Date(assignment.dueAt).toLocaleString()}</small></div><div className="content-actions"><button disabled={index === 0} onClick={() => move("assignments", module.assignments, index, -1)}>↑</button><button disabled={index === module.assignments.length - 1} onClick={() => move("assignments", module.assignments, index, 1)}>↓</button><button onClick={() => setEditing(`assignment-${assignment.id}`)}>Edit</button></div></>}</div>)}</div>

            <form className="combined-material-form" onSubmit={(event) => addMaterial(event, module.id)}><h4>Add learning content</h4><p className="material-help">Use one topic for everything below. Add a note, video, link or file—or add several together.</p><label>Topic or title<input name="title" placeholder="e.g. Introduction to Linux" required /></label><fieldset><legend>Lesson note</legend><label>Lesson note<textarea name="lessonContent" rows="8" placeholder="Write or paste the lesson note here…" /></label></fieldset><fieldset><legend>YouTube video</legend><label>YouTube URL<input name="videoUrl" type="url" placeholder="https://youtube.com/watch?v=…" /></label></fieldset><fieldset><legend>Resource link or file</legend><label>Resource URL<input name="resourceUrl" type="url" placeholder="https://…" /></label><label>Upload file<input name="file" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.zip" /></label><small>Maximum file size: 10 MB.</small></fieldset><button className="button light-border">Add selected content to this week</button></form>
            <form onSubmit={(event) => addAssignment(event, module.id)}><h4>Create assignment</h4><label>Title<input name="title" required /></label><AssignmentInstructions /><UploadSlots /><label>Deadline<input name="dueAt" type="datetime-local" required /></label><label>Maximum score<input name="maxScore" type="number" min="1" max="1000" defaultValue="100" required /></label><button className="button light-border">Create assignment</button></form>
            <button className="button primary full" onClick={() => togglePublished(module)}>{module.published ? "Return module to draft" : "Publish module to students"}</button>
          </div>}
        </article>)}</div>
      </div>}
      {view === "submissions" && <div className="submission-review-list">{submissions.length === 0 ? <div className="empty">No assignment submissions yet.</div> : submissions.map((submission) => <article key={submission.id}><div className="submission-heading"><div><span>{submission.assignmentTitle}</span><h3>{submission.studentName}</h3><p>{submission.email} · Submitted {new Date(submission.submittedAt).toLocaleString()}</p></div><div><b className={`work-status ${submission.status}`}>{submissionLabel(submission.status)}</b>{submission.isLate ? <b className="late-flag">Late</b> : null}</div></div>{submission.submissionUrl && <a href={submission.submissionUrl} target="_blank" rel="noreferrer">Open submitted project ↗</a>}<SubmissionFiles submission={submission} />{submission.note && <p className="student-note">“{submission.note}”</p>}<AssignmentReview submission={submission} assignment={modules.flatMap(module => module.assignments).find(item => String(item.id) === String(submission.assignmentId))} request={api} reload={load} /></article>)}</div>}
      {view === "progress" && <div className="material-progress-monitor"><div className="progress-status-summary">{["done", "in_progress", "not_started"].map((status) => <article key={status}><span>{submissionLabel(status)}</span><strong>{materialProgress.filter((item) => item.status === status).length}</strong></article>)}</div>{materialProgress.length === 0 ? <div className="empty">Progress will appear when approved students and learning materials are available.</div> : <><div className="material-progress-filters"><label>Learning material<select value={progressMaterial} onChange={(event) => setProgressMaterial(event.target.value)}><option value="">All materials</option>{progressMaterials.map((item) => <option key={item.materialId} value={item.materialId}>Week {item.weekNumber} · {item.materialTitle} ({item.materialType})</option>)}</select></label><label>Week<select value={progressWeek} onChange={(event) => setProgressWeek(event.target.value)}><option value="">All weeks</option>{progressWeeks.map((week) => <option key={week} value={week}>Week {week}</option>)}</select></label><label>Status<select value={progressStatus} onChange={(event) => setProgressStatus(event.target.value)}><option value="">All statuses</option><option value="done">Done</option><option value="in_progress">In progress</option><option value="not_started">Not started</option></select></label><label>Find learner<input type="search" value={progressSearch} onChange={(event) => setProgressSearch(event.target.value)} placeholder="Name or email" /></label><button type="button" className="button light-border" onClick={clearProgressFilters} disabled={!progressMaterial && !progressWeek && !progressStatus && !progressSearch}>Clear filters</button></div><div className="progress-filter-result" role="status"><b>{filteredMaterialProgress.length}</b> of {materialProgress.length} learner-material records shown</div>{filteredMaterialProgress.length === 0 ? <div className="empty">No students match these filters.</div> : <div className="progress-table"><div className="progress-table-head"><b>Learner</b><b>Material</b><b>Week</b><b>Status</b></div>{filteredMaterialProgress.map((item) => <article key={`${item.studentId}-${item.materialId}`}><span><b>{item.studentName}</b><small>{item.email}</small></span><span><b>{item.materialTitle}</b><small>{item.materialType}</small></span><span>Week {item.weekNumber}</span><b className={`material-progress-status ${item.status}`}>{submissionLabel(item.status)}</b></article>)}</div>}</>}</div>}
    </section>
  );
  return (
    <section className="learning-center student-learning"><div className="learning-head"><div><p className="eyebrow">DevOps programme</p><h2>Learning workspace</h2><p>Open your lessons, mark your progress and review learning resources.</p></div><div className="course-progress"><strong>{progress.percentage}%</strong><span>{progress.completed} of {progress.total} assignments completed</span></div></div><div className="progress-track"><span style={{ width: `${progress.percentage}%` }} /></div><p className="form-message success">{message}</p>{modules.length === 0 ? <div className="empty">Your learning modules will appear here when they are published.</div> : <div className="student-modules">{modules.map((module) => { return <article key={module.id} id={`learning-week-${module.weekNumber}`} tabIndex={-1} className="learning-destination"><div className="student-module-head"><span>Week {module.weekNumber}</span><div><h3>{module.title}</h3><p>{module.summary}</p></div>{module.isComplete && <b className="week-complete">Week complete</b>}</div>{module.weekNumber === 13 && <WeekGuide week={module} />}{module.materials.length > 0 && <div className="student-materials"><h4>1. Learning materials</h4>{orderedMaterials(module).map((material) => <StudentMaterial key={material.id} material={material} onProgress={updateMaterialProgress} />)}</div>}{module.weekNumber === 13 && <WeekActivityPrompt module={module} />}{module.assignments.map((assignment) => <AssignmentCard key={assignment.id} assignment={assignment} onSubmitted={load} />)}{module.weekNumber !== 13 && <WeekActivityPrompt module={module} />}</article>; })}</div>}</section>
  );
}

const CLASS_MEETING_URL = "https://meet.google.com/paj-rthm-woe";


function StudentProgressOverview({ user, onNavigate, onUnreadChange }) {
  const academy=useAcademySettings();
  const [data, setData] = useState({ learning: null, attendance: null, quizzes: null, pendingQuizzes: null, announcements: null, overall: null });
  const [message, setMessage] = useState("Loading your progress…");
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    Promise.all([api("/student/learning?assignments=all"), api("/student/attendance"), api("/student/quiz-results"), api("/student/pending-quizzes"), api("/announcements"), api("/student/overall-leaderboard")])
      .then(([learning, attendance, quizzes, pendingQuizzes, announcements, overall]) => {
        setData({ learning, attendance, quizzes, pendingQuizzes, announcements, overall });
        onUnreadChange(announcements.unreadCount);
        setMessage("");
      })
      .catch((error) => setMessage(error.message));
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const classSession = classSessionStatus(clock,academy);
  const nextClass = classSession.date;
  const assignments = data.learning?.modules.flatMap((module) =>
    module.assignments.map((assignment) => ({ ...assignment, moduleTitle: module.title, weekNumber: module.weekNumber })),
  ) || [];
  const outstanding = assignments
    .filter((assignment) => assignment.assignmentType === "portal"
      && (assignment.submissionStatus === "rejected" || (!assignment.closedAt && !assignment.submissionId)))
    .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
  const pendingQuizzes = data.pendingQuizzes || [];
  const upcomingDeadline = outstanding.find(assignment => new Date(assignment.dueAt) >= clock);
  const feedback = assignments.filter(assignment => assignment.feedback && ["completed", "rejected"].includes(assignment.submissionStatus))
    .sort((a,b) => Date.parse(b.reviewedAt || b.submittedAt || "") - Date.parse(a.reviewedAt || a.submittedAt || ""))[0];
  const assignmentLink = assignment => `/portal/student/assignments?week=${assignment.weekNumber}&assignment=${encodeURIComponent(assignment.id)}`;
  const localDate = date => new Intl.DateTimeFormat("en-GB", { weekday:"short", day:"numeric", month:"short", hour:"2-digit", minute:"2-digit", timeZone:academy.classTimezone, timeZoneName:"short" }).format(date);
  const quizAverage = data.quizzes?.length
    ? Math.round(data.quizzes.reduce((total, quiz) => total + Number(quiz.percentage || 0), 0) / data.quizzes.length)
    : 0;
  const performance = data.overall?.currentStudent;
  const eligibility = data.overall?.certificateEligibility;
  const overallScore = performance?.overallScore ?? null;
  const certificateScore = eligibility?.overallScore ?? null;
  const scoreGap = eligibility && certificateScore !== null ? Math.max(0, eligibility.requiredScore - certificateScore) : eligibility?.requiredScore || 75;
  const scoreProgress = certificateScore === null ? 0 : Math.min(100, Math.round(certificateScore * 100 / (eligibility?.requiredScore || 75)));
  const performanceAreas = performance ? [
    { label: "Quiz", score: performance.quizScore, page: "Live quiz" },
    { label: "Assignments", score: performance.assignmentScore, page: "Assignments" },
    { label: "Class Activity", score: performance.activityScore, page: "Class Activity" },
    { label: "Attendance", score: performance.attendanceScore, page: "Attendance" },
  ] : [];
  const focusArea = performanceAreas.filter((area) => area.score !== null).sort((left, right) => left.score - right.score)[0];
  const firstName = user.fullName.split(" ")[0];
  return (
    <section className="student-progress-overview">
      <div className="progress-welcome">
        <div><p className="eyebrow">DevOps student portal</p><h1>Welcome back, {firstName}.</h1><p>Here is your progress and what needs your attention next.</p></div>
        <ProfileAvatar user={user}/>
      </div>
      <ContinueLearning />
      <nav className="overview-next-details" aria-label="Classes, deadlines and feedback">
        {nextClass && <button type="button" onClick={() => onNavigate("Live class")}><small>{classSession.isLive ? "Live now" : "Next class"}</small><strong>{classSession.isLive ? "Open live class" : localDate(nextClass)}</strong></button>}
        {upcomingDeadline && <a href={assignmentLink(upcomingDeadline)}><small>Next deadline · {localDate(new Date(upcomingDeadline.dueAt))}</small><strong>{upcomingDeadline.title}</strong></a>}
        {feedback && <a href={assignmentLink(feedback)}><small>Mentor feedback</small><strong>{feedback.title}</strong></a>}
      </nav>
      {message && <div className="progress-loading">{message}</div>}
      {!message && <>
        {data.announcements.announcements[0] && <button className="dashboard-announcement" onClick={() => onNavigate("Announcements")}><span>{data.announcements.announcements[0].category}</span><div><strong>{data.announcements.announcements[0].title}</strong><p>{data.announcements.announcements[0].message}</p></div><b>View update</b></button>}
        {performance?.temporaryZeros?.length > 0 && <section className="attention-card" aria-label="Temporary zeros">
          <h2>Missing work: temporary zeros</h2>
          <p>These items currently count as zero in your overall grade. Submit assignments or finish the quizzes to clear the temporary zeros. Ask your mentor to reopen anything you can’t access.</p>
          <ul>{performance.temporaryZeros.map(item => <li key={item.kind + item.id}><button type="button" className="button light-border" onClick={() => onNavigate(item.kind === "quiz" ? "Live quiz" : "Assignments")}>{item.title} · 0/{item.maxPoints}</button></li>)}</ul>
        </section>}
        <div className="progress-metrics">
          <button onClick={() => onNavigate("Attendance")}><span>Attendance</span><strong>{data.attendance.summary.percentage}%</strong><small>{data.attendance.summary.attended} of {data.attendance.summary.total} counted sessions</small></button>
          <button onClick={() => onNavigate("Leaderboard")}><span>Overall score</span><strong>{overallScore === null ? "—" : `${overallScore}/100`}</strong><small>{performance ? `Position #${performance.rank} · ${performance.categoriesCounted}/4 categories` : "Complete activities to receive a score"}</small></button>
          <button onClick={() => onNavigate("Assignments")}><span>Learning progress</span><strong>{data.learning.progress.completed}/{data.learning.progress.total}</strong><small>{outstanding.length ? `${outstanding.length} assignment${outstanding.length === 1 ? "" : "s"} need attention` : "All available assignments are up to date"}</small></button>
          <button onClick={() => onNavigate("Live quiz")}><span>Quiz average</span><strong>{quizAverage}%</strong><small>{data.quizzes.length} completed attempt{data.quizzes.length === 1 ? "" : "s"}</small></button>
        </div>
        <section className={`overview-certificate-card ${eligibility?.eligible ? "eligible" : "not-eligible"}`}>
          <div className="certificate-score-ring" style={{ background: `conic-gradient(${eligibility?.eligible ? "#11855f" : "#d29b32"} ${scoreProgress * 3.6}deg, var(--theme-border, #e3e9e6) 0deg)` }}><span>{certificateScore === null ? "—" : certificateScore}</span><small>/100</small></div>
          <div className="certificate-overview-copy"><span className="progress-kicker">Certificate journey</span><h2>{eligibility?.eligible ? "You are certificate eligible" : "Keep building toward your certificate"}</h2><p>{eligibility?.eligible ? `Excellent work — your overall score meets the ${eligibility.requiredScore}/100 certificate requirement.` : certificateScore === null ? `Your overall score will appear as you complete quizzes, assignments and attendance. The certificate requirement is ${eligibility?.requiredScore || 75}/100.` : `You are ${scoreGap} point${scoreGap === 1 ? "" : "s"} away from the ${eligibility.requiredScore}/100 certificate requirement.`}</p><div className="certificate-threshold"><span style={{ width: `${scoreProgress}%` }} /></div><small>{certificateScore === null ? "Start completing assessed activities" : eligibility?.eligible ? "Requirement achieved" : `${certificateScore}/100 current · ${eligibility?.requiredScore || 75}/100 required`}</small></div>
          <div className="certificate-score-breakdown">{performanceAreas.map((area) => <button key={area.label} onClick={() => onNavigate(area.page)}><span>{area.label}</span><strong>{area.score === null ? "—" : area.score}</strong></button>)}{focusArea && !eligibility?.eligible && <button className="focus-recommendation" onClick={() => onNavigate(focusArea.page)}><span>Best next move</span><strong>Improve {focusArea.label.toLowerCase()} →</strong></button>}<button className="certificate-overview-link" onClick={() => onNavigate("Certificates")}><span>Credential status</span><strong>View certificates →</strong></button></div>
        </section>
        <div className="progress-columns">
          <section className={`next-class-card ${classSession.isLive ? "live" : ""}`}>
            <span className="progress-kicker">{classSession.isLive ? <><i aria-hidden="true" /> Meeting is live</> : "Next live session"}</span>
            <h2>{classSession.isLive ? "Class is live — join now" : nextClass ? new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: academy.classTimezone }).format(nextClass) : "Class schedule"}</h2>
            <p>Live DevOps class · {academy.classTime} · {academy.classDurationMinutes} minutes · {academy.classTimezone}</p>
            <a className="button gold" href={academy.meetingUrl} target="_blank" rel="noreferrer">{classSession.isLive ? "Join live meeting" : "Join meeting"}</a>
          </section>
          <section className="attention-card pending-work-card">
            <div className="progress-section-title"><div><span>Your action list</span><h2>Pending on you</h2></div><strong>{outstanding.length + pendingQuizzes.length} pending</strong></div>
            <div className="pending-work-summary">
              <button onClick={() => onNavigate("Assignments")}><span>Assignments</span><strong>{outstanding.length}</strong><small>{outstanding.length ? "Still to submit" : "All caught up"}</small></button>
              <button onClick={() => onNavigate("Live quiz")}><span>Quizzes</span><strong>{pendingQuizzes.length}</strong><small>{pendingQuizzes.length ? "Ready to join" : "Nothing active"}</small></button>
            </div>
            {outstanding.length === 0 && pendingQuizzes.length === 0 ? <p className="progress-empty">You are all caught up. Nothing is pending on you.</p> : <div className="pending-work-list">
              {pendingQuizzes.slice(0, 2).map((quiz) => {
                const canJoin = ["live", "lobby"].includes(quiz.status);
                return <button key={`quiz-${quiz.id}`} onClick={() => onNavigate("Live quiz")}><i className="pending-work-icon quiz">Q</i><div><small>Quiz · {quiz.status === "live" ? "Live now" : quiz.status === "lobby" ? "Waiting room open" : "Not completed"}</small><h3>{quiz.title}</h3><p>{canJoin ? `Join with code ${quiz.joinCode}` : "You missed this quiz — ask your admin to reopen it"}</p></div><b className={quiz.status === "live" ? "live-now" : quiz.status === "lobby" ? "upcoming" : "overdue"}>{quiz.status === "live" ? "Join now" : quiz.status === "lobby" ? "Join room" : "Missed"}</b></button>;
              })}
              {outstanding.slice(0, Math.max(1, 4 - pendingQuizzes.length)).map((assignment) => {
                const overdue = new Date(assignment.dueAt) < new Date();
                const redo = ["rejected", "needs_correction"].includes(assignment.submissionStatus) || (assignment.score != null && Number(assignment.score) === 0);
                return <button key={`assignment-${assignment.id}`} onClick={() => onNavigate("Assignments")}><i className="pending-work-icon assignment">A</i><div><small>Week {assignment.weekNumber} · {assignment.moduleTitle}</small><h3>{assignment.title}</h3><p>{redo ? "This assignment still needs to be completed successfully" : `Due ${new Date(assignment.dueAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`}</p></div><b className={redo || overdue ? "overdue" : "upcoming"}>{redo ? "Redo" : overdue ? "Overdue" : "Submit"}</b></button>;
              })}
            </div>}
          </section>
        </div>
        <section className="recent-quiz-card">
          <div className="progress-section-title"><div><span>Performance</span><h2>Recent quiz results</h2></div><button onClick={() => onNavigate("Live quiz")}>Quiz history</button></div>
          {data.quizzes.length === 0 ? <p className="progress-empty">Your quiz results will appear here after your first completed quiz.</p> : <div>{data.quizzes.slice(0, 3).map((quiz) => <article key={quiz.id}><div><h3>{quiz.title}</h3><p>{new Date(quiz.completedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} · Attempt {quiz.attemptNo}</p></div><span>{quiz.correctCount}/{quiz.totalQuestions} correct</span><strong>{quiz.percentage}%</strong></article>)}</div>}
        </section>
      </>}
    </section>
  );
}

function AnnouncementsCenter({ mode, demo = false, onUnreadChange = () => {} }) {
  const staff = mode === "staff";
  const [announcements, setAnnouncements] = useState([]);
  const [message, setMessage] = useState(demo ? "Connect the backend to publish announcements." : "");
  async function load() {
    if (demo) return;
    try {
      const data = await api("/announcements");
      setAnnouncements(data.announcements);
      onUnreadChange(data.unreadCount);
    } catch (error) { setMessage(error.message); }
  }
  useEffect(() => { load(); }, [mode, demo]);
  async function publish(event) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const data = await api("/staff/announcements", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      setMessage(data.message); form.reset(); load();
    } catch (error) { setMessage(error.message); }
  }
  async function markRead(announcement) {
    if (announcement.readAt) return;
    try { await api(`/announcements/${announcement.id}/read`, { method: "POST" }); load(); }
    catch (error) { setMessage(error.message); }
  }
  async function remove(announcement) {
    if (!window.confirm(`Delete “${announcement.title}”?`)) return;
    try { const data = await api(`/staff/announcements/${announcement.id}`, { method: "DELETE" }); setMessage(data.message); load(); }
    catch (error) { setMessage(error.message); }
  }
  return <section className="announcements-center">
    <div className="announcements-head"><div><p className="eyebrow">Academy updates</p><h2>{staff ? "Publish announcements" : "Announcements"}</h2><p>{staff ? "Share class information with every learner." : "Class reminders, links and important programme updates."}</p></div></div>
    <p className="form-message success">{message}</p>
    {staff && !demo && <form className="announcement-form" onSubmit={publish}>
      <label>Title<input name="title" maxLength="180" required /></label>
      <label>Category<select name="category"><option value="general">General update</option><option value="class">Class reminder</option><option value="quiz">Quiz</option><option value="assignment">Assignment</option></select></label>
      <label className="announcement-message">Message<textarea name="message" rows="4" required /></label>
      <label>Meeting or resource link<input name="meetingLink" type="url" placeholder="https://…" /></label>
      <label>Expires (optional)<input name="expiresAt" type="datetime-local" /></label>
      <button className="button primary">Publish announcement</button>
    </form>}
    <div className="announcement-list">{announcements.length === 0 ? <div className="empty">No announcements yet.</div> : announcements.map((announcement) => <article key={announcement.id} className={`${announcement.readAt ? "read" : "unread"} ${announcement.expired ? "expired" : ""}`}>
      <div className="announcement-meta"><b>{announcement.category}</b><span>{new Date(announcement.createdAt).toLocaleString("en-GB")}</span>{announcement.expired && <strong>Expired</strong>}</div>
      <h3>{announcement.title}</h3><p>{announcement.message}</p>
      <footer><span>Posted by {announcement.authorName}{announcement.expiresAt ? ` · Expires ${new Date(announcement.expiresAt).toLocaleString("en-GB")}` : ""}</span><div>{announcement.meetingLink && <a className="button gold" href={announcement.meetingLink} target="_blank" rel="noreferrer">Open link</a>}{!staff && !announcement.readAt && <button className="button light-border" onClick={() => markRead(announcement)}>Mark as read</button>}{staff && <button className="delete-announcement" onClick={() => remove(announcement)}>Delete</button>}</div></footer>
    </article>)}</div>
  </section>;
}

function NotificationsCenter({ onNavigate, userId }) {
  const [items, setItems] = useState([]);
  const [message, setMessage] = useState("Loading notifications…");
  const [deletingId, setDeletingId] = useState(null);
  async function load() {
    try { const data = await api("/notifications"); setItems(data.notifications); setMessage(""); }
    catch (error) { setMessage(error.message); }
  }
  useEffect(() => { load(); }, []);
  async function open(item) {
    if (!item.readAt) await api(`/notifications/${item.id}/read`, { method: "POST" });
    if (item.actionTarget) onNavigate(item.actionTarget); else load();
  }
  async function deleteNotification(item) {
    if (!window.confirm(`Delete “${item.title}”?`)) return;
    setDeletingId(item.id);
    try {
      await api(`/notifications/${item.id}`, { method: "DELETE" });
      setItems(current => current.filter(notification => notification.id !== item.id));
      setMessage("Notification deleted.");
    } catch (error) { setMessage(error.message); }
    finally { setDeletingId(null); }
  }
  return <section className="notifications-center"><div className="learning-head"><div><p className="eyebrow">My updates</p><h2>Notifications</h2><p>Learning updates, deadlines and mentor feedback.</p></div></div>{message && <p className="form-message" role="status">{message}</p>}<div className="notification-list">{items.length === 0 && message !== "Loading notifications…" ? <div className="empty">You have no notifications yet.</div> : items.map((item) => <article key={item.id} className={item.readAt ? "read" : "unread"}><button className="notification-open" onClick={() => open(item)}><b>{item.category}</b><span><strong>{item.title}</strong><small>{item.message}</small></span><time>{new Date(item.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</time></button><button type="button" className="notification-delete" disabled={deletingId === item.id} onClick={() => deleteNotification(item)} aria-label={`Delete ${item.title}`}>{deletingId === item.id ? "Deleting…" : "Delete"}</button></article>)}</div></section>;
}

function SecurityCenter({ role, currentEmail = "", demo = false }) {
  const [message, setMessage] = useState(demo ? "Password changes are unavailable in offline preview." : "");
  const [emailStep, setEmailStep] = useState("request");
  const [pendingEmail, setPendingEmail] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (values.newPassword !== values.confirmPassword) { setMessage("New passwords do not match."); return; }
    try {
      const data = await api("/auth/change-password", { method: "PATCH", body: JSON.stringify(values) });
      setMessage(data.message); form.reset();
      if (data.token) {
        localStorage.setItem("lw_token", data.token);
        window.location.reload();
      }
    } catch (error) { setMessage(error.message); }
  }
  async function requestEmailChange(event) {
    event.preventDefault(); setEmailBusy(true); setEmailMessage("Sending verification code…");
    const form = event.currentTarget;
    try {
      const data = await api("/auth/change-email/request", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      setPendingEmail(data.newEmail); setEmailStep("confirm"); setEmailMessage(data.message); form.reset();
    } catch (error) { setEmailMessage(error.message); }
    finally { setEmailBusy(false); }
  }
  async function confirmEmailChange(event) {
    event.preventDefault(); setEmailBusy(true); setEmailMessage("Checking code…");
    try {
      const data = await api("/auth/change-email/confirm", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) });
      if (data.token) localStorage.setItem("lw_token", data.token);
      setEmailMessage(data.message); setTimeout(() => window.location.reload(), 800);
    } catch (error) { setEmailMessage(error.message); setEmailBusy(false); }
  }
  return <><BiometricSettings currentEmail={currentEmail} demo={demo}/><section className="security-center"><div><p className="eyebrow">Account security</p><h2>Change password</h2><p>{role === "student" ? "Student sessions expire after eight hours. You will be asked to sign in again." : "Your portal session remains active until you log out."}</p></div><form className="security-form" onSubmit={submit}><label>Current password<PasswordInput name="currentPassword" autoComplete="current-password" /></label><label>New password<PasswordInput name="newPassword" autoComplete="new-password" minLength="8" /></label><label>Confirm new password<PasswordInput name="confirmPassword" autoComplete="new-password" minLength="8" /></label><button className="button primary" disabled={demo}>Change password</button><p className="form-message success">{message}</p></form></section>{role === "student" && <section className="security-center email-change-center"><div><p className="eyebrow">Account email</p><h2>Change email</h2><p>Your current email is <strong>{currentEmail}</strong>. For security, you must enter your password and verify the new address with a code.</p></div>{emailStep === "request" ? <form className="security-form" onSubmit={requestEmailChange}><label>New email address<input name="newEmail" type="email" autoComplete="email" required /></label><label>Current password<PasswordInput name="currentPassword" autoComplete="current-password" /></label><button className="button primary" disabled={demo || emailBusy}>{emailBusy ? "Sending…" : "Send verification code"}</button><p className="form-message" role="status">{emailMessage}</p></form> : <form className="security-form" onSubmit={confirmEmailChange}><div className="verification-destination">Code sent to <strong>{pendingEmail}</strong></div><label>6-digit verification code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength="6" placeholder="000000" required /></label><button className="button primary" disabled={emailBusy}>{emailBusy ? "Verifying…" : "Verify and change email"}</button><button type="button" className="button light-border" disabled={emailBusy} onClick={() => { setEmailStep("request"); setEmailMessage(""); }}>Use a different email</button><p className="form-message" role="status">{emailMessage}</p></form>}</section>}{role !== "student" && <EmailNotificationControl demo={demo} />}</>;
}

function EmailNotificationControl({ demo = false }) {
  const [enabled, setEnabled] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (demo) { setEnabled(false); return; }
    api("/staff/email-settings").then((data) => setEnabled(data.enabled)).catch((error) => setMessage(error.message));
  }, [demo]);
  async function toggle() {
    const next = !enabled;
    if (!next && !window.confirm("Switch off ALL email notifications? Applications, password resets, reminders and every other system email will stop.")) return;
    setSaving(true); setMessage("");
    try {
      const data = await api("/staff/email-settings", { method: "PATCH", body: JSON.stringify({ enabled: next }) });
      setEnabled(data.enabled); setMessage(data.message);
    } catch (error) { setMessage(error.message); }
    finally { setSaving(false); }
  }
  return <section className={`email-master-control ${enabled ? "on" : "off"}`}>
    <div><p className="eyebrow">Communication control</p><h2>Email notifications</h2><p>This master switch controls every outgoing system email. In-app portal notifications will continue to work.</p></div>
    <div className="email-control-status"><span className={`email-state ${enabled ? "on" : "off"}`}>{enabled === null ? "Loading…" : enabled ? "ON" : "OFF"}</span><p>{enabled ? "Application emails, password resets, learning alerts and reminders can be sent." : "No application, password-reset, learning, quiz, class, attendance or test email will be sent to anyone."}</p><button type="button" className={`button ${enabled ? "email-off-button" : "primary"}`} disabled={demo || saving || enabled === null} onClick={toggle}>{saving ? "Saving…" : enabled ? "Switch off all emails" : "Switch emails back on"}</button>{message && <p className="form-message success" role="status">{message}</p>}</div>
  </section>;
}

const storyTypeLabel = (value) => ({ testimony: "Testimony", success_story: "Success story", learning_journey: "Learning journey" }[value] || value);

function StudentStoriesCenter() {
  const emptyDraft = { storyType: "testimony", title: "", content: "" };
  const [stories, setStories] = useState([]);
  const [draft, setDraft] = useState(emptyDraft);
  const [editingId, setEditingId] = useState(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const load = () => api("/student/stories").then(setStories).catch((error) => setMessage(error.message));
  useEffect(() => { load(); }, []);
  function edit(story) {
    setEditingId(story.id);
    setDraft({ storyType: story.storyType, title: story.title, content: story.content });
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function cancel() { setEditingId(null); setDraft(emptyDraft); }
  async function submit(event) {
    event.preventDefault(); setSaving(true); setMessage("");
    try {
      const data = await api(editingId ? `/student/stories/${editingId}` : "/student/stories", {
        method: editingId ? "PATCH" : "POST", body: JSON.stringify(draft),
      });
      setMessage(data.message); cancel(); await load();
    } catch (error) { setMessage(error.message); }
    finally { setSaving(false); }
  }
  async function remove(story) {
    if (!window.confirm(`Delete “${story.title}”? This cannot be undone.`)) return;
    try { const data = await api(`/student/stories/${story.id}`, { method: "DELETE" }); setMessage(data.message); if (editingId === story.id) cancel(); await load(); }
    catch (error) { setMessage(error.message); }
  }
  return <section className="stories-center">
    <div className="stories-heading"><p className="eyebrow">Your voice</p><h2>Share your Livingworth story</h2><p>Tell future learners about your testimony, success or learning journey. Your mentor will review it before it appears on the homepage.</p></div>
    <form className="story-form" onSubmit={submit}>
      <label>Story type<select value={draft.storyType} onChange={(event) => setDraft({ ...draft, storyType: event.target.value })}><option value="testimony">Testimony</option><option value="success_story">Success story</option><option value="learning_journey">Learning journey</option></select></label>
      <label>Title<input value={draft.title} maxLength="180" required placeholder="For example: From beginner to deploying my first application" onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
      <label>Your story<textarea value={draft.content} minLength="40" maxLength="5000" required placeholder="What changed for you? What did you learn or achieve?" onChange={(event) => setDraft({ ...draft, content: event.target.value })} /><small>{draft.content.length}/5,000 characters</small></label>
      <div className="story-form-actions"><button className="button primary" disabled={saving}>{saving ? "Saving…" : editingId ? "Save and resubmit" : "Submit for review"}</button>{editingId && <button type="button" className="button light-border" onClick={cancel}>Cancel edit</button>}</div>
      {message && <p className="form-message success" role="status">{message}</p>}
    </form>
    <div className="story-list"><h2>My submissions</h2>{stories.length === 0 ? <div className="empty">You have not submitted a story yet.</div> : stories.map((story) => <article className={`story-card ${story.status}`} key={story.id}>
      <div className="story-card-head"><div><small>{storyTypeLabel(story.storyType)}</small><h3>{story.title}</h3></div><b className={`status ${story.status}`}>{story.status}</b></div>
      <p>{story.content}</p>{story.rejectionReason && <p className="story-reason"><b>Mentor feedback:</b> {story.rejectionReason}</p>}
      <small>Submitted {new Date(story.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</small>
      <div className="story-actions">{story.status !== "approved" && <button className="button light-border" onClick={() => edit(story)}>Edit</button>}<button className="button story-delete" onClick={() => remove(story)}>Delete</button></div>
    </article>)}</div>
  </section>;
}

function StaffStoriesCenter({ demo = false }) {
  const [stories, setStories] = useState([]);
  const [status, setStatus] = useState("");
  const [reasons, setReasons] = useState({});
  const [message, setMessage] = useState(demo ? "Story moderation is unavailable in offline preview." : "");
  const load = () => { if (!demo) api(`/staff/stories${status ? `?status=${status}` : ""}`).then(setStories).catch((error) => setMessage(error.message)); };
  useEffect(() => { load(); }, [status, demo]);
  async function review(story, nextStatus) {
    if (nextStatus === "approved" && !window.confirm(`Publish “${story.title}” on the homepage?`)) return;
    try {
      const data = await api(`/staff/stories/${story.id}/review`, { method: "PATCH", body: JSON.stringify({ status: nextStatus, rejectionReason: reasons[story.id] || "" }) });
      setMessage(data.message); await load();
    } catch (error) { setMessage(error.message); }
  }
  async function feature(story) {
    try { const data = await api(`/staff/stories/${story.id}/featured`, { method: "PATCH", body: JSON.stringify({ featured: !story.featured }) }); setMessage(data.message); await load(); }
    catch (error) { setMessage(error.message); }
  }
  async function remove(story) {
    if (!window.confirm(`Permanently delete “${story.title}”?`)) return;
    try { const data = await api(`/staff/stories/${story.id}`, { method: "DELETE" }); setMessage(data.message); await load(); }
    catch (error) { setMessage(error.message); }
  }
  return <section className="stories-center"><div className="stories-heading"><p className="eyebrow">Student voices</p><h2>Stories & testimonials</h2><p>Review student submissions before they are published on the academy homepage.</p></div>
    <label>Filter by status<select className="story-filter" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All submissions</option><option value="pending">Pending review</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></label>
    {message && <p className="form-message success" role="status">{message}</p>}
    <div className="story-list">{stories.length === 0 ? <div className="empty">No stories match this view.</div> : stories.map((story) => <article className={`story-card ${story.status}`} key={story.id}>
      <div className="story-card-head"><div><small>{storyTypeLabel(story.storyType)} · {story.studentName} · {story.studentEmail}</small><h3>{story.title}</h3></div><div>{story.featured && <span className="story-featured">★ Featured</span>} <b className={`status ${story.status}`}>{story.status}</b></div></div>
      <p>{story.content}</p>{story.rejectionReason && <p className="story-reason"><b>Rejection reason:</b> {story.rejectionReason}</p>}
      {story.status !== "approved" && <div className="story-review-actions"><textarea value={reasons[story.id] || ""} onChange={(event) => setReasons({ ...reasons, [story.id]: event.target.value })} maxLength="500" placeholder="Reason required when rejecting" /><button className="button story-approve" onClick={() => review(story, "approved")}>Approve & publish</button><button className="button story-reject" onClick={() => review(story, "rejected")}>Reject</button></div>}
      <div className="story-actions">{story.status === "approved" && <button className="button light-border" onClick={() => feature(story)}>{story.featured ? "Remove featured" : "Feature story"}</button>}<button className="button story-delete" onClick={() => remove(story)}>Delete</button></div>
    </article>)}</div>
  </section>;
}


function printCertificate(event) {
  const entry = event.currentTarget.closest(".certificate-entry");
  document.body.classList.add("printing-certificate");
  entry?.classList.add("printing");
  window.print();
  entry?.classList.remove("printing");
  document.body.classList.remove("printing-certificate");
}

function CertificateDocument({ certificate }) {
  const valid = certificate.status === "valid";
  return <article className="certificate-document">
    <div className="certificate-border">
      <img src="/livingworth-wordmark.png" alt="Livingworth Academy" />
      <p className="certificate-kicker">Livingworth Academy</p>
      <h2>Certificate of Completion</h2>
      <p>This certificate is proudly presented to</p>
      <h3>{certificate.studentName}</h3>
      <p>for successfully completing</p>
      <h4>{certificate.courseTitle}</h4>
      <p className="certificate-date">Completed {new Date(certificate.completionDate).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</p>
      <div className="certificate-signatures"><span><b>{certificate.issuedBy}</b><small>Lead Mentor</small></span><span><b>{new Date(certificate.issuedAt).toLocaleDateString("en-GB")}</b><small>Date issued</small></span></div>
      <footer><span>Certificate ID: <b>{certificate.certificateNumber}</b></span><span className={valid ? "certificate-valid" : "certificate-revoked"}>{valid ? "Verified credential" : "Revoked credential"}</span></footer>
    </div>
  </article>;
}

function CertificateVerification({ navigate, initialNumber = "" }) {
  const [number, setNumber] = useState(initialNumber);
  const [certificate, setCertificate] = useState(null);
  const [message, setMessage] = useState("");
  async function verify(value = number) {
    const code = String(value || "").trim().toUpperCase();
    if (!code) { setMessage("Enter a certificate ID."); return; }
    try {
      const result = await api(`/certificates/verify/${encodeURIComponent(code)}`);
      setCertificate(result); setMessage("");
      window.history.replaceState({}, "", `?verify=${encodeURIComponent(code)}`);
    } catch (error) { setCertificate(null); setMessage(error.message); }
  }
  useEffect(() => { if (initialNumber) verify(initialNumber); }, []);
  return <main className="certificate-verification-page">
    <header><Logo /><button className="text-btn" onClick={() => navigate("home")}>Return home</button></header>
    <section className="certificate-verification-panel">
      <p className="eyebrow">Credential verification</p><h1>Verify a Livingworth certificate</h1>
      <p>Enter the certificate ID printed at the bottom of the certificate.</p>
      <form onSubmit={(event) => { event.preventDefault(); verify(); }}><input value={number} onChange={(event) => setNumber(event.target.value.toUpperCase())} placeholder="LWA-2026-XXXXXXXXXX" aria-label="Certificate ID" /><button className="button primary">Verify certificate</button></form>
      {message && <p className="certificate-error" role="alert">{message}</p>}
      {certificate && <><div className={certificate.status === "valid" ? "verification-result valid" : "verification-result revoked"}><strong>{certificate.status === "valid" ? "✓ Valid certificate" : "✕ Revoked certificate"}</strong><span>{certificate.studentName} · {certificate.courseTitle}</span><small>Certificate ID {certificate.certificateNumber}</small></div><div className="certificate-entry"><CertificateDocument certificate={certificate} />{certificate.status === "valid" && <div className="certificate-actions"><button className="button primary" onClick={printCertificate}>Print / Save PDF</button></div>}</div></>}
    </section>
  </main>;
}

function StudentCertificates() {
  const [certificates, setCertificates] = useState([]);
  const [eligibility, setEligibility] = useState(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    Promise.all([api("/student/certificates"), api("/student/certificate-eligibility")])
      .then(([certificateData, eligibilityData]) => { setCertificates(certificateData); setEligibility(eligibilityData); })
      .catch(error => setMessage(error.message));
  }, []);
  return <section className="certificates-center"><div className="certificates-heading"><p className="eyebrow">Your achievements</p><h2>My certificates</h2><p>View, print or save your issued Livingworth Academy certificates.</p></div>
    {message && <p className="form-message">{message}</p>}
    {eligibility && <div className={`certificate-eligibility ${eligibility.eligible ? "eligible" : "not-eligible"}`}><div><span>Certificate eligibility</span><strong>{eligibility.eligible ? "Eligible" : "Not yet eligible"}</strong></div><b>{eligibility.overallScore == null ? "No score yet" : `${eligibility.overallScore}/100`}</b><p>{eligibility.eligible ? `Well done — you have met the required overall score of ${eligibility.requiredScore}/100.` : eligibility.overallScore == null ? `Complete your quizzes, class activities, assignments and attendance records to build your overall score. You need at least ${eligibility.requiredScore}/100.` : `Keep going — improve your overall score by ${eligibility.requiredScore - eligibility.overallScore} point${eligibility.requiredScore - eligibility.overallScore === 1 ? "" : "s"} to reach the required ${eligibility.requiredScore}/100.`}</p></div>}
    {certificates.length === 0 ? <div className="empty">No certificate has been issued to you yet.</div> : certificates.map(certificate => <div className="certificate-entry" key={certificate.id}><CertificateDocument certificate={certificate}/><div className="certificate-actions"><a className="button light-border" href={`/?verify=${encodeURIComponent(certificate.certificateNumber)}`} target="_blank" rel="noreferrer">Open verification page</a><button className="button primary" onClick={printCertificate}>Print / Save PDF</button></div></div>)}
  </section>;
}

function StaffCertificates({ demo = false }) {
  const academy=useAcademySettings();
  const [certificates, setCertificates] = useState([]);
  const [students, setStudents] = useState([]);
  const [eligibilityByStudent, setEligibilityByStudent] = useState(new Map());
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [deletingCertificateId, setDeletingCertificateId] = useState(null);
  async function load() {
    if (demo) return;
    try {
      const [certificateData, studentData, performanceData] = await Promise.all([api("/staff/certificates"), api("/staff/students"), api("/staff/overall-leaderboard")]);
      setCertificates(certificateData); setStudents(studentData);
      setEligibilityByStudent(new Map(performanceData.leaderboard.map(student => [Number(student.id), { overallScore: student.overallScore, eligible: student.overallScore !== null && student.overallScore >= academy.certificateRequiredScore }])));
    } catch (error) { setMessage(error.message); }
  }
  useEffect(() => { load(); }, [demo, academy.certificateRequiredScore]);
  async function issue(event) {
    event.preventDefault(); setBusy(true);
    try {
      const form = event.currentTarget;
      const data = await api("/staff/certificates", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      form.reset(); setMessage(data.message); await load();
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  async function revoke(certificate) {
    const reason = window.prompt(`Reason for revoking ${certificate.certificateNumber}:`);
    if (reason === null) return;
    if (!reason.trim()) { setMessage("Enter a reason for revocation."); return; }
    if (!window.confirm("Revoke this certificate? The public verification page will show it as revoked.")) return;
    try { const data = await api(`/staff/certificates/${certificate.id}/revoke`, { method: "PATCH", body: JSON.stringify({ reason }) }); setMessage(data.message); await load(); }
    catch (error) { setMessage(error.message); }
  }
  async function deleteCertificate(certificate) {
    if (!window.confirm(`Permanently delete certificate ${certificate.certificateNumber} for ${certificate.studentName}? This cannot be undone and its verification record will disappear.`)) return;
    setDeletingCertificateId(certificate.id);
    try { const data = await api(`/staff/certificates/${certificate.id}`, { method: "DELETE" }); setMessage(data.message); await load(); }
    catch (error) { setMessage(error.message); }
    finally { setDeletingCertificateId(null); }
  }
  function copyLink(certificate) {
    navigator.clipboard.writeText(`${socketOrigin}/?verify=${encodeURIComponent(certificate.certificateNumber)}`);
    setMessage("Verification link copied.");
  }
  if (demo) return <div className="empty">Connect the backend to issue and verify certificates.</div>;
  return <section className="certificates-center">
    <div className="certificates-heading"><p className="eyebrow">Academy credentials</p><h2>Certificates</h2><p>Issue verifiable certificates to students whose overall score is at least {academy.certificateRequiredScore}/100.</p></div>
    <form className="certificate-issue-form" onSubmit={issue}><label>Eligible student<select name="studentId" required><option value="">Choose eligible student</option>{students.map(student => { const result = eligibilityByStudent.get(Number(student.id)); return <option key={student.id} value={student.id} disabled={!result?.eligible}>{student.fullName} · {result?.overallScore == null ? "No overall score — not eligible" : `${result.overallScore}/100${result.eligible ? " — eligible" : " — not eligible"}`}</option>; })}</select><small>Students need an overall score of {academy.certificateRequiredScore}/100 or higher.</small></label><label>Course completed<input name="courseTitle" defaultValue="DevOps Engineering Bootcamp" maxLength="180" required /></label><label>Completion date<input name="completionDate" type="date" max={new Date().toISOString().slice(0, 10)} required /></label><button className="button primary" disabled={busy}>{busy ? "Issuing…" : "Issue certificate"}</button></form>
    <p className="form-message success">{message}</p>
    <div className="certificate-admin-list">{certificates.length === 0 ? <div className="empty">No certificates issued yet.</div> : certificates.map(certificate => <article key={certificate.id}><div><strong>{certificate.studentName}</strong><span>{certificate.courseTitle}</span><small>{certificate.certificateNumber} · issued {new Date(certificate.issuedAt).toLocaleDateString()}</small></div><b className={certificate.status === "valid" ? "certificate-valid" : "certificate-revoked"}>{certificate.status}</b><button className="button light-border" onClick={() => copyLink(certificate)}>Copy verification link</button>{certificate.status === "valid" ? <button className="button certificate-revoke-button" onClick={() => revoke(certificate)}>Revoke</button> : <button className="button certificate-delete-button" disabled={deletingCertificateId === certificate.id} onClick={() => deleteCertificate(certificate)}>{deletingCertificateId === certificate.id ? "Deleting…" : "Delete permanently"}</button>}</article>)}</div>
  </section>;
}


function LiveClassCenter({ mode, user, demo = false }) {
  const academy=useAcademySettings();
  const staff = mode === "staff";
  const [classes, setClasses] = useState([]), [selectedClass, setSelectedClass] = useState(null),
    [attendanceRoster, setAttendanceRoster] = useState([]), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const load = () => {
    if (demo) return;
    api("/live-classes").then(setClasses).catch(error => setMessage(error.message));
  };
  useEffect(() => { load(); const timer = setInterval(load, 20000); return () => clearInterval(timer); }, [demo]);
  useEffect(() => {
    if (!staff || !selectedClass) { setAttendanceRoster([]); return; }
    const refresh = () => api(`/staff/live-classes/${selectedClass.id}/attendance`).then(setAttendanceRoster).catch(() => {});
    refresh(); const timer = setInterval(refresh, 20000); return () => clearInterval(timer);
  }, [staff, selectedClass?.id]);
  async function createClass(event) {
    event.preventDefault(); setBusy(true);
    try {
      const form = event.currentTarget, values = Object.fromEntries(new FormData(form));
      values.scheduledAt = new Date(values.scheduledAt).toISOString();
      const result = await api("/staff/live-classes", { method: "POST", body: JSON.stringify(values) });
      form.reset(); setMessage(`${result.message} Code: ${result.attendanceCode}`); await load();
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  async function openMeeting(item) {
    try {
      if (staff && item.status === "scheduled") {
        const result = await api(`/staff/live-classes/${item.id}/start`, { method: "PATCH" });
        setMessage(result.message); item = { ...item, status: "live" }; await load();
      }
      if (item.status !== "live") return setMessage("This class has not started.");
      window.open(item.meetingUrl || academy.meetingUrl, "_blank", "noopener,noreferrer");
    } catch (error) { setMessage(error.message); }
  }
  async function endClass(item) {
    if (!window.confirm("End this class? Students will still have until the attendance deadline to submit the code.")) return;
    try { const result = await api(`/staff/live-classes/${item.id}/end`, { method: "PATCH" }); setMessage(result.message); await load(); }
    catch (error) { setMessage(error.message); }
  }
  async function deleteClass(item) {
    if (!window.confirm(`Delete ${item.title}? Its live-class participation details will be removed.`)) return;
    try { const result = await api(`/staff/live-classes/${item.id}`, { method: "DELETE" }); setMessage(result.message); await load(); }
    catch (error) { setMessage(error.message); }
  }
  async function submitAttendance(event) {
    event.preventDefault(); setBusy(true);
    try {
      const form = event.currentTarget;
      const result = await api("/live-classes/attendance", { method: "POST", body: JSON.stringify({ code: new FormData(form).get("code") }) });
      form.reset(); setMessage(result.message); await load();
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  function copyCode(item) {
    navigator.clipboard.writeText(item.attendanceCode);
    setMessage(`Attendance code ${item.attendanceCode} copied.`);
  }
  if (demo) return <div className="empty">Connect the backend to schedule Google Meet classes.</div>;
  return <section className="live-class-center">
    <header><div><p className="eyebrow">Google Meet classroom</p><h2>Live class & attendance</h2><p>Join class in Google Meet and record attendance securely before the configured deadline.</p></div></header>
    {staff && <form className="live-class-form" onSubmit={createClass}><label>Class title<input name="title" placeholder="Friday DevOps live class" maxLength="180" required /></label><label>Date and time<input name="scheduledAt" type="datetime-local" required /></label><label>Duration<input name="durationMinutes" type="number" min="15" max="240" defaultValue={academy.classDurationMinutes} required /></label><label>Google Meet link<input name="meetingUrl" type="url" defaultValue={academy.meetingUrl} pattern="https://meet\.google\.com/.*" required /></label><button className="button primary" disabled={busy}>{busy ? "Scheduling…" : "Schedule class"}</button></form>}
    {!staff && <form className="attendance-code-form" onSubmit={submitAttendance}><div><span>Class attendance</span><h3>Enter the code announced during class</h3><p>Submit it before the attendance deadline shown for the class.</p></div><input name="code" aria-label="Attendance code" placeholder="ABC234" minLength="6" maxLength="6" autoCapitalize="characters" required /><button className="button primary" disabled={busy}>{busy ? "Submitting…" : "Submit attendance"}</button></form>}
    <p className="form-message success">{message}</p>
    <div className="live-class-list">{classes.length ? classes.map(item => {
      const expired = item.attendanceExpiresAt && new Date(item.attendanceExpiresAt) < new Date();
      const attendanceWindow = item.attendanceExpiresAt ? (expired ? "expired" : `open until ${new Date(item.attendanceExpiresAt).toLocaleString()}`) : "not available for this older class";
      return <article key={item.id} className={`live-class-${item.status}`}><div><span>{item.status}</span><h3>{item.title}</h3><p>{new Date(item.scheduledAt).toLocaleString()} · {item.durationMinutes} minutes</p><small>Attendance {attendanceWindow}</small>{staff && <div className="attendance-code-display"><b>{item.attendanceCode || "Legacy class"}</b>{item.attendanceCode && <button type="button" onClick={() => copyCode(item)}>Copy code</button>}<small>{item.attendanceCount} submitted</small></div>}{!staff && item.attendanceSubmitted && <b className="attendance-submitted">Attendance submitted ✓</b>}</div><div className="live-class-actions">{item.status === "live" && <button className="button primary" onClick={() => openMeeting(item)}>Open Google Meet</button>}{staff && item.status === "scheduled" && <button className="button primary" onClick={() => openMeeting(item)}>Start & open Meet</button>}{!staff && item.status === "scheduled" && <span>Waiting for mentor</span>}{staff && <button className="button light-border" onClick={() => setSelectedClass(item)}>View attendance</button>}{staff && item.status === "live" && <button className="button class-end" onClick={() => endClass(item)}>End class</button>}{staff && item.status !== "live" && <button className="button light-border" onClick={() => deleteClass(item)}>Delete</button>}</div></article>;
    }) : <div className="empty">{staff ? "No Google Meet classes scheduled yet." : "Your mentor has not scheduled a class yet."}</div>}</div>
    {staff && selectedClass && <section className="live-class-participants attendance-code-roster"><div className="progress-section-title"><div><span>Code submissions</span><h3>{selectedClass.title}</h3></div><button onClick={() => setSelectedClass(null)}>Close</button></div>{attendanceRoster.length ? attendanceRoster.map(person => <article key={person.studentId}><span className={person.submittedAt ? "class-online" : "class-offline"} /><strong>{person.fullName}</strong><small>{person.submittedAt ? `Submitted ${new Date(person.submittedAt).toLocaleString()}` : "Not submitted"}</small></article>) : <p>No approved students found.</p>}</section>}
  </section>;
}


function StudentDashboard({ user, logout }) {
  const [active, setActive] = usePortalSection("student", user.mustChangePassword ? "Security" : "Overview");
  const [unreadAnnouncements, setUnreadAnnouncements] = useState(0);
  const [isClassRep, setIsClassRep] = useState(Boolean(user.isClassRep));
  useEffect(() => { const open = (event) => { const target=event?.detail||sessionStorage.getItem('lw_push_pending_target'); if (portalItems.student.includes(target)) setActive(target); sessionStorage.removeItem('lw_push_pending_target'); }; open(null); window.addEventListener('lw-push-open',open); return()=>window.removeEventListener('lw-push-open',open); }, []);
  useEffect(() => { api("/announcements").then((data) => setUnreadAnnouncements(data.unreadCount)).catch(() => {}); }, []);
  useEffect(() => { if (active === "Attendance") api("/auth/me").then(data => setIsClassRep(Boolean(data.isClassRep))).catch(() => {}); }, [active]);
  return (
    <ActivitySessionGate bypass={user.mustChangePassword} key={user.id} logout={logout} onUnlocked={()=>setActive("Overview")} renderActivity={(id,done)=><ClassActivityCenter mode="student" requiredActivityId={id} onSessionContinue={done}/>}>
    <PortalShell role="student" user={user} active={active} items={portalItems.student} onSelect={setActive} logout={logout} unreadAnnouncements={unreadAnnouncements} forceSecurity={user.mustChangePassword}>
        {active === "About & Help" && <AboutHelp role="student"/>}
        {active === "Overview" && <StudentProgressOverview user={user} onNavigate={setActive} onUnreadChange={setUnreadAnnouncements} />}
        {active === "Calendar" && <LearningCalendar onNavigate={setActive} demo={user.demo}/> }
        {active === "Notifications" && <><PushSettings userId={user.id}/><NotificationsCenter onNavigate={setActive} userId={user.id}/></>}
        {active === "My stories" && <StudentStoriesCenter />}
        {active === "Announcements" && <AnnouncementsCenter mode="student" onUnreadChange={setUnreadAnnouncements} />}
        {active === "Programme" && <ProgrammeProgress />}
        {active === "Attendance" && <AttendanceCenter mode={isClassRep ? "rep" : "student"} />}
        {active === "Learning" && <LearningCenter mode="student" />}
        {active === "Class Activity" && <ClassActivityCenter mode="student" />}
        {active === "Assignments" && <AssignmentsCenter />}
        {active === "Projects" && <ProjectsCenter />}
        {active === "Certificates" && <StudentCertificates />}
        {active === "Leaderboard" && <StudentOverallLeaderboard user={user} />}
        {active === "Live class" && <LiveClassCenter mode="student" user={user} />}
        {active === "Live quiz" && <QuizCenter mode="student" />}
        {active === "Security" && <div className="student-account-settings"><StudentProfileEditor /><SecurityCenter role="student" currentEmail={user.email} /></div>}
    </PortalShell>
    </ActivitySessionGate>
  );
}

function ClassActivityCenter({ mode, demo = false, requiredActivityId = null, onSessionContinue = null }) {
  const staff = mode !== "student";
  const [weeks, setWeeks] = useState([]), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const [selectedWeekId, setSelectedWeekId] = useState(null), [draft, setDraft] = useState(null);
  const [activeActivityId, setActiveActivityId] = useState(null), [answers, setAnswers] = useState({}), [result, setResult] = useState(null);
  const [attempts, setAttempts] = useState([]), [selectedAttempt, setSelectedAttempt] = useState(null);
  const [deletingAttemptId, setDeletingAttemptId] = useState(null), [attemptMessage, setAttemptMessage] = useState("");
  const load = async () => {
    if (demo) { setMessage("Connect the backend to manage private class activities."); return; }
    try {
      const data = await api(staff ? "/staff/class-activities" : "/student/class-activities");
      setWeeks(requiredActivityId ? (data || []).filter(week => Number(week.activity?.id) === Number(requiredActivityId)) : data || []);
      if (staff && selectedWeekId && !data.some(week => Number(week.id) === Number(selectedWeekId))) setSelectedWeekId(null);
      if (!staff && activeActivityId && !data.some(week => Number(week.activity?.id) === Number(activeActivityId))) setActiveActivityId(null);
    } catch (error) { setMessage(error.message); }
  };
  useEffect(() => { load(); }, [mode, demo, requiredActivityId]);
  useEffect(() => { if (requiredActivityId && !activeActivityId && !result && weeks.some(week=>Number(week.activity?.id)===Number(requiredActivityId))) setActiveActivityId(requiredActivityId); }, [requiredActivityId, weeks, activeActivityId, result]);
  useEffect(() => { if (staff && !selectedWeekId && weeks.length) setSelectedWeekId(weeks[0].id); }, [staff, selectedWeekId, weeks]);
  useEffect(() => { setAttemptMessage(""); }, [selectedWeekId]);
  useEffect(() => {
    if (!staff || !selectedWeekId || demo) { setAttempts([]); setSelectedAttempt(null); return; }
    setSelectedAttempt(null);
    api(`/staff/class-activities/${selectedWeekId}/results`).then(setAttempts).catch(error => setMessage(error.message));
  }, [staff, selectedWeekId, demo, weeks]);
  const requestedWeek = Number(new URLSearchParams(window.location.search).get("week"));
  useEffect(() => {
    if (staff || !requestedWeek || activeActivityId || result) return;
    const card = document.getElementById(`class-activity-week-${requestedWeek}`);
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      card.focus({ preventScroll: true });
    }
  }, [staff, requestedWeek, weeks, activeActivityId, result]);
  const selectedWeek = weeks.find(week => Number(week.id) === Number(selectedWeekId));
  useEffect(() => {
    if (!staff || !selectedWeek) { setDraft(null); return; }
    const activity = selectedWeek.activity;
    setDraft({ title: activity?.title || `Week ${selectedWeek.weekNumber} Class Activity`, instructions: activity?.instructions || "Complete this private knowledge check after reviewing this week's learning materials.", allowRetakes: Boolean(activity?.allowRetakes), questions: activity?.questions?.length ? activity.questions.map(q => ({ ...q, options: q.options?.length ? q.options : ["", "", "", ""], correctAnswers: q.correctAnswers || [] })) : [newActivityQuestion()] });
  }, [staff, selectedWeekId, weeks]);

  async function saveActivity(event) {
    event.preventDefault(); setBusy(true);
    try {
      const data = await api(`/staff/class-activities/${selectedWeekId}`, { method: "PUT", body: JSON.stringify(draft) });
      setMessage(data.message); await load();
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  async function removeActivity() {
    if (!selectedWeek?.activity || !window.confirm(`Remove the private activity for Week ${selectedWeek.weekNumber}? This also removes its attempts and results.`)) return;
    try { const data = await api(`/staff/class-activities/${selectedWeekId}`, { method: "DELETE" }); setMessage(data.message); await load(); }
    catch (error) { setMessage(error.message); }
  }
  async function submitQuiz(event) {
    event.preventDefault(); setBusy(true);
    try {
      const data = await api(`/student/class-activities/${activeActivityId}/submit`, { method: "POST", body: JSON.stringify({ answers }) });
      setResult(data); setMessage(data.message); await load();
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  function updateQuestion(index, field, value) {
    setDraft(current => ({ ...current, questions: current.questions.map((question, i) => i === index ? { ...question, [field]: value } : question) }));
  }
  function updateOption(qIndex, optionIndex, value) {
    setDraft(current => ({ ...current, questions: current.questions.map((question, i) => i === qIndex ? { ...question, options: question.options.map((option, j) => j === optionIndex ? value : option) } : question) }));
  }
  function updateMultiAnswer(qIndex, optionIndex, checked) {
    const current = draft.questions[qIndex].correctAnswers || [];
    updateQuestion(qIndex, "correctAnswers", checked ? [...new Set([...current, optionIndex])] : current.filter(index => index !== optionIndex));
  }
  async function showAttempt(attemptId) {
    try { setSelectedAttempt(await api(`/staff/class-activities/attempts/${attemptId}`)); }
    catch (error) { setMessage(error.message); }
  }
  async function removeAttempt(attempt) {
    if (!window.confirm(`Delete attempt ${attempt.attemptNo} for ${attempt.studentName} (${attempt.score}%) in Week ${selectedWeek.weekNumber}?\n\nThis permanently removes this attempt and its saved answers. If it is their only completed attempt, they can take the activity again.`)) return;
    setDeletingAttemptId(attempt.id); setAttemptMessage("");
    try {
      const data = await api(`/staff/class-activities/attempts/${attempt.id}`, { method: "DELETE" });
      setAttempts(current => current.filter(item => Number(item.id) !== Number(attempt.id)));
      setSelectedAttempt(current => Number(current?.id) === Number(attempt.id) ? null : current);
      await load(); setAttemptMessage(data.message);
    } catch (error) { setAttemptMessage(error.message); }
    finally { setDeletingAttemptId(null); }
  }

  if (staff) return <section className="class-activity-center">
    <header className="class-activity-page-head"><div><p className="eyebrow">Private knowledge checks</p><h2>Class Activity</h2><p>Create a self-paced quiz for each week. Learners see their own answer reviews. Aggregate activity grades contribute to the overall leaderboard.</p></div></header>
    {message && <p className="form-message success" role="status">{message}</p>}
    <div className="class-activity-staff-layout"><nav className="class-activity-week-list" aria-label="Weekly activities">{weeks.map(week => <button key={week.id} className={Number(week.id) === Number(selectedWeekId) ? "active" : ""} onClick={() => setSelectedWeekId(week.id)}><span>Week {week.weekNumber}</span><b>{week.title}</b><small>{week.activity ? `${week.activity.questions.length} questions · ${week.activity.stats.attempts} attempts` : "Activity not set"}</small></button>)}{!weeks.length && <div className="empty">No weekly modules are available yet.</div>}</nav>
      {selectedWeek && draft && <div className="class-activity-editor"><div className="class-activity-materials"><div><p className="eyebrow">Week {selectedWeek.weekNumber} materials</p><h3>{selectedWeek.title}</h3><p>Review these resources before writing questions.</p></div>{selectedWeek.materials.length ? selectedWeek.materials.map(material => <article key={material.id}><b>{material.title}</b><small>{material.materialType}{material.visible === false ? " · hidden from students" : " · visible to students"}</small>{material.lessonContent && <details><summary>Read lesson note</summary><div className="class-activity-note"><AssignmentMarkdown>{material.lessonContent}</AssignmentMarkdown></div></details>}{material.resourceUrl && <a href={material.resourceUrl} target="_blank" rel="noreferrer">Open material ↗</a>}</article>) : <p className="empty">No learning materials are attached to this week.</p>}</div>
        <form className="class-activity-form" onSubmit={saveActivity}><h3>{selectedWeek.activity ? "Edit private class activity" : "Create private class activity"}</h3>{selectedWeek.activity?.stats.attempts > 0 && <p className="activity-lock-note">Learners have submitted attempts, so these questions are locked to protect their saved results.</p>}<label>Activity title<input value={draft.title} maxLength="180" onChange={event => setDraft({ ...draft, title: event.target.value })} required /></label><label>Opening instructions<textarea value={draft.instructions} maxLength="10000" rows="3" onChange={event => setDraft({ ...draft, instructions: event.target.value })} /></label><label className="inline-check"><input type="checkbox" checked={draft.allowRetakes} onChange={event => setDraft({ ...draft, allowRetakes: event.target.checked })} /> Allow learners to retake this activity</label>
          <div className="class-activity-question-list">{draft.questions.map((question, qIndex) => <article className="class-activity-question-editor" key={question.id || `new-${qIndex}`}><header><b>Question {qIndex + 1}</b><button type="button" className="delete-content" disabled={draft.questions.length <= 1} onClick={() => setDraft({ ...draft, questions: draft.questions.filter((_, index) => index !== qIndex) })}>Remove</button></header><label>Question type<select value={question.questionType || "single_choice"} onChange={event => updateQuestion(qIndex, "questionType", event.target.value)}><option value="single_choice">Objective · one correct option</option><option value="multiple_selection">Objective · select all correct options</option><option value="true_false">True or false</option><option value="short_answer">Question and answer · short answer</option></select></label><label>Question<textarea value={question.prompt} rows="3" maxLength="1200" onChange={event => updateQuestion(qIndex, "prompt", event.target.value)} required /></label>
            {question.questionType === "short_answer" ? <label>Accepted answer(s)<small>For alternate accepted answers, separate each with |</small><input value={question.correctText || ""} maxLength="500" placeholder="e.g. git status | git status --short" onChange={event => updateQuestion(qIndex, "correctText", event.target.value)} required /></label> : question.questionType === "true_false" ? <label>Correct answer<select value={question.correctIndex ?? 0} onChange={event => updateQuestion(qIndex, "correctIndex", Number(event.target.value))}><option value={0}>True</option><option value={1}>False</option></select></label> : <div className="activity-answer-options"><span>Answer options <small>{question.questionType === "multiple_selection" ? "Mark every correct option" : "Choose the correct option"}</small></span>{(question.options || ["", "", "", ""]).map((option, optionIndex) => <label key={optionIndex} className="activity-option-row">{question.questionType === "multiple_selection" ? <input type="checkbox" checked={(question.correctAnswers || []).includes(optionIndex)} onChange={event => updateMultiAnswer(qIndex, optionIndex, event.target.checked)} /> : <input type="radio" name={`correct-${selectedWeek.id}-${qIndex}`} checked={Number(question.correctIndex || 0) === optionIndex} onChange={() => updateQuestion(qIndex, "correctIndex", optionIndex)} />}<input value={option} placeholder={`Option ${optionIndex + 1}`} onChange={event => updateOption(qIndex, optionIndex, event.target.value)} required /></label>)}</div>}
            <label>Explanation after submission<textarea value={question.explanation || ""} rows="2" maxLength="1500" onChange={event => updateQuestion(qIndex, "explanation", event.target.value)} placeholder="Explain why the answer is correct." /></label></article>)}</div>
          <button type="button" className="button light-border" onClick={() => setDraft({ ...draft, questions: [...draft.questions, newActivityQuestion()] })} disabled={draft.questions.length >= 50}>Add question</button><div className="class-activity-save-row"><button className="button primary" disabled={busy || selectedWeek.activity?.stats.attempts > 0}>{busy ? "Saving…" : "Save class activity"}</button>{selectedWeek.activity && <button type="button" className="button light-border" onClick={removeActivity}>Remove activity</button>}</div></form>
        {selectedWeek.activity && <section className="class-activity-attempts"><h3>Learner attempts</h3>{attemptMessage && <p className="form-message" role="status">{attemptMessage}</p>}{attempts.length ? attempts.map(attempt => <article key={attempt.id}><div><b>{attempt.studentName}</b><small>{attempt.email} · Attempt {attempt.attemptNo} · {new Date(attempt.completedAt).toLocaleString()}</small></div><strong>{attempt.score}%</strong><div className="class-activity-attempt-actions"><button className="button light-border" onClick={() => showAttempt(attempt.id)}>Review</button><button className="button light-border activity-delete-attempt" aria-label={`Delete attempt ${attempt.attemptNo} for ${attempt.studentName}`} disabled={deletingAttemptId !== null} onClick={() => removeAttempt(attempt)}>{Number(deletingAttemptId) === Number(attempt.id) ? "Deleting…" : "Delete attempt"}</button></div></article>) : <p className="empty">No learner attempts for this week yet.</p>}{selectedAttempt && <div className="staff-activity-review"><h4>Attempt {selectedAttempt.attemptNo} · {selectedAttempt.score}%</h4>{selectedAttempt.answers.map((answer, index) => <article key={index}><b>{index + 1}. {answer.prompt}</b><small>{answer.isCorrect ? "Correct" : "Incorrect"} · Learner answer: {Array.isArray(answer.answer) ? answer.answer.join(", ") : answer.answer || "No answer"}</small></article>)}</div>}</section>}
      </div>}
    </div>
  </section>;

  const activeWeek = weeks.find(week => Number(week.activity?.id) === Number(activeActivityId));
  const activeActivity = activeWeek?.activity;
  if (demo) return <section className="class-activity-center"><h2>Class Activity</h2><p>Connect the backend to see private weekly activities.</p></section>;
  if (requiredActivityId && !activeActivity && !result) return <section className="class-activity-center"><p role="status">{message || "Loading your required activity…"}</p><button type="button" className="button light-border" onClick={()=>load()}>Retry activity</button><button type="button" className="button light-border" onClick={()=>void onSessionContinue?.()}>Check learning access</button></section>;
  if (activeActivity && !result) return <section className="class-activity-center">{message && <p className="form-message" role="alert">{message}</p>}{!requiredActivityId && <button className="button light-border" onClick={() => { setActiveActivityId(null); setAnswers({}); }}>← Back to activities</button>}<header className="class-activity-page-head"><div><p className="eyebrow">Week {activeWeek.weekNumber} · Private activity</p><h2>{activeActivity.title}</h2><p>{activeActivity.instructions}</p><small>{activeActivity.questions.length} questions · Your answers and result are private.</small></div></header><form className="student-private-quiz" onSubmit={submitQuiz}>{activeActivity.questions.map((question, index) => <article key={question.id}><span>Question {index + 1} of {activeActivity.questions.length}</span><h3>{question.prompt}</h3>{question.questionType === "short_answer" ? <label>Your answer<input value={answers[question.id] || ""} onChange={event => setAnswers({ ...answers, [question.id]: event.target.value })} required /></label> : question.questionType === "multiple_selection" ? <fieldset>{question.options.map((option, optionIndex) => <label key={optionIndex}><input type="checkbox" checked={(answers[question.id] || []).includes(optionIndex)} onChange={event => { const current = answers[question.id] || []; setAnswers({ ...answers, [question.id]: event.target.checked ? [...current, optionIndex] : current.filter(value => value !== optionIndex) }); }} />{option}</label>)}</fieldset> : question.options.map((option, optionIndex) => <label className="student-quiz-option" key={optionIndex}><input type="radio" name={`answer-${question.id}`} checked={Number(answers[question.id]) === optionIndex} onChange={() => setAnswers({ ...answers, [question.id]: optionIndex })} required />{option}</label>)}</article>)}<button className="button primary" disabled={busy}>{busy ? "Submitting…" : "Submit private activity"}</button></form></section>;
  if (result) return <section className="class-activity-center">{onSessionContinue&&<div className="activity-session-complete"><h3>Activity complete — your learning is unlocked</h3><p>You have completed the activity for this sign-in. All published learning weeks are now available.</p><button type="button" className="button primary" onClick={()=>void onSessionContinue()}>Continue to learning →</button></div>}<div className="private-quiz-result"><p className="eyebrow">Private result</p><h2>{activeActivity?.title || "Class activity complete"}</h2><strong>{result.score}%</strong><p>{result.correctCount} of {result.totalQuestions} correct</p><div>{result.review?.map((answer, index) => <article key={index} className={answer.isCorrect ? "correct" : "incorrect"}><h3>{index + 1}. {answer.prompt}</h3><p>Your answer: <b>{Array.isArray(answer.answer) ? answer.answer.map(value => answer.options[value]).join(", ") : answer.questionType === "single_choice" || answer.questionType === "true_false" ? answer.options[answer.answer] : answer.answer}</b></p><p>Correct answer: <b>{answer.questionType === "short_answer" ? answer.correctText : answer.questionType === "multiple_selection" ? answer.correctAnswers.map(value => answer.options[value]).join(", ") : answer.options[answer.correctIndex]}</b></p>{answer.explanation && <small>{answer.explanation}</small>}</article>)}</div>{!requiredActivityId&&<button className="button primary" onClick={() => { setResult(null); setActiveActivityId(null); setAnswers({}); load(); }}>Back to class activities</button>}</div></section>;
  return <section className="class-activity-center"><header className="class-activity-page-head"><div><p className="eyebrow">Your weekly knowledge checks</p><h2>Class Activity</h2><p>Complete one unfinished weekly activity at each sign-in, then access all published learning materials. You can also practise available activities here. Your answers and reviews stay private.</p></div></header>{message && <p className="form-message success" role="status">{message}</p>}<div className="student-class-activity-list">{weeks.length ? weeks.map(week => <article key={week.id} id={`class-activity-week-${week.weekNumber}`} tabIndex={-1} className={requestedWeek === Number(week.weekNumber) ? "activity-requested-week" : ""}><header><span>Week {week.weekNumber}</span><div><h3>{week.activity.title}</h3><p>{week.title}</p></div>{week.activity.lastAttempt && <strong className="private-score">{week.activity.lastAttempt.score}%</strong>}</header>{week.activity.lastAttempt ? <><p>Completed {new Date(week.activity.lastAttempt.completedAt).toLocaleString()} · Attempt {week.activity.lastAttempt.attemptNo}</p><button className="button light-border" onClick={() => { setActiveActivityId(week.activity.id); setResult({ score: week.activity.lastAttempt.score, correctCount: week.activity.lastAttempt.correctCount, totalQuestions: week.activity.lastAttempt.totalQuestions, review: week.activity.review }); }}>Review answers</button>{week.activity.allowRetakes && <button className="button primary" onClick={() => { setResult(null); setAnswers({}); setActiveActivityId(week.activity.id); }}>Retake activity</button>}</> : week.activity.canStart ? <><p>{week.activity.instructions || `${week.activity.questions.length} private questions`}</p><p className="activity-material-ready">Activity available. Completing activities does not lock later learning weeks.</p><button className="button primary" onClick={() => { setResult(null); setAnswers({}); setActiveActivityId(week.activity.id); }}>Start private activity</button></> : <p className="activity-locked">Complete the activity assigned for this sign-in first. Your published learning weeks open after that one activity.</p>}</article>) : <div className="empty">No class activities are available yet.</div>}</div></section>;
}

function newActivityQuestion() {
  return { prompt: "", questionType: "single_choice", options: ["", "", "", ""], correctIndex: 0, correctAnswers: [], correctText: "", explanation: "" };
}

function QuizResults({ mode, onLive, initialAttemptId=null }) {
  const [completion,setCompletion]=useState(null);
  const staff = mode === "admin";
  const [results, setResults] = useState(staff ? { attempts: [], summary: {}, topics: [], hardestQuestions: [], leaderboard: [] } : []);
  const [quizzes, setQuizzes] = useState([]);
  const [quizId, setQuizId] = useState("");
  const [student, setStudent] = useState("");
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState("");
  const [deletingAttemptId, setDeletingAttemptId] = useState(null);
  async function load() {
    try {
      if (staff) {
        const params = new URLSearchParams();
        if (quizId) params.set("quizId", quizId);
        if (student) params.set("student", student);
        setResults(await api(`/staff/quiz-results?${params}`));
      } else setResults(await api("/student/quiz-results"));
      setMessage("");
    } catch (error) { setMessage(error.message); }
  }
  useEffect(() => {
    load();
    if (staff) api("/admin/quizzes").then(setQuizzes).catch(() => {});
  }, [mode, quizId]);
  async function openResult(id) {
    try { setSelected(await api(`/student/quiz-results/${id}`)); }
    catch (error) { setMessage(error.message); }
  }
  useEffect(()=>{if(initialAttemptId&&!staff)void openResult(initialAttemptId)},[initialAttemptId]);
  async function showCompletion(attempt){try{setCompletion(await api(`/student/quiz-completion/${attempt.quizId}?attemptId=${attempt.id}`));setMessage("")}catch(error){setMessage(error.message)}}

  async function exportResults() {
    const params = new URLSearchParams();
    if (quizId) params.set("quizId", quizId);
    if (student) params.set("student", student);
    const response = await fetch(`/api/staff/quiz-results/export?${params}`, { headers: { Authorization: `Bearer ${localStorage.getItem("lw_token")}` } });
    if (!response.ok) { setMessage("Could not export quiz results."); return; }
    const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement("a");
    link.href = url; link.download = "livingworth-quiz-results.csv"; link.click(); URL.revokeObjectURL(url);
  }
  async function deleteParticipation(attempt) {
    if (!window.confirm(`Delete ${attempt.studentName}'s attempt ${attempt.attemptNo} for “${attempt.title}”? This removes only this participation and its answers.`)) return;
    setDeletingAttemptId(attempt.id);
    try {
      const result = await api(`/staff/quiz-results/${attempt.id}`, { method: "DELETE" });
      await load();
      setMessage(result.message);
    } catch (error) { setMessage(error.message); }
    finally { setDeletingAttemptId(null); }
  }
  if(completion)return <QuizCompletion result={completion} backLabel="Back to quiz history" onBack={()=>setCompletion(null)} onReview={()=>{const id=completion.self?.attemptId;setCompletion(null);void openResult(id)}}/>;
  if (selected) return <section className="quiz-results"><div className="quiz-mode-tabs"><button onClick={() => setSelected(null)}>← Quiz history</button></div><div className="result-detail-head"><div><p className="eyebrow">Answer review</p><h2>{selected.title}</h2><p>Attempt {selected.attemptNo} · {selected.correctCount}/{selected.totalQuestions} correct · Average response {(selected.averageResponseMs / 1000).toFixed(1)}s</p></div><strong>{Math.round(selected.correctCount * 100 / selected.totalQuestions)}/100</strong></div><div className="answer-review">{selected.answers.map((answer) => <article key={answer.sequenceNo} className={answer.isCorrect ? "right" : "wrong"}><div><span>Question {answer.sequenceNo} · {answer.materialTitle}</span><h3>{answer.prompt}</h3></div><p>Your answer: <b>{answer.options[answer.answerIndex]}</b></p><p>Correct answer: <b>{answer.options[answer.correctIndex]}</b></p><small>{(answer.responseMs / 1000).toFixed(1)} seconds</small></article>)}</div></section>;
  return <section className="quiz-results">
    <div className="quiz-mode-tabs"><button onClick={onLive}>Live quiz</button><button className="active">Results & history</button></div>
    <div className="quiz-heading"><div><p className="eyebrow">Quiz performance</p><h2>{staff ? "Class results and insights" : "My quiz history"}</h2></div>{staff && <button className="button light-border" onClick={exportResults}>Export CSV</button>}</div>
    <p className="form-message">{message}</p>
    {staff ? <>
      <form className="quiz-result-filters" onSubmit={(event) => { event.preventDefault(); load(); }}><label>Quiz<select value={quizId} onChange={(event) => setQuizId(event.target.value)}><option value="">All quizzes</option>{quizzes.map((quiz) => <option key={quiz.id} value={quiz.id}>{quiz.title}</option>)}</select></label><label>Student<input value={student} onChange={(event) => setStudent(event.target.value)} placeholder="Name or email" /></label><button className="button primary">Search</button></form>
      <div className="quiz-result-metrics">{[["Students", results.summary.participants || 0], ["Attempts", results.summary.attempts || 0], ["Class average", `${results.summary.average || 0}%`], ["Pass rate", `${results.summary.passRate || 0}%`], ["Highest", `${results.summary.highest || 0}%`], ["Unanswered", results.summary.unanswered || 0]].map(([label, value]) => <article key={label}><span>{label}</span><strong>{value}</strong></article>)}</div>
      {results.leaderboard?.length > 0 && <div className="leaderboard result-leaderboard"><h3>{quizId ? "Class leaderboard" : "Combined class leaderboard"}</h3>{results.leaderboard.map((attempt, index) => <div key={attempt.id}><b>#{index + 1}</b><span>{attempt.studentName}</span><span className="leaderboard-result"><small>{attempt.correctCount}/{attempt.totalQuestions} correct{attempt.combined ? ` · ${attempt.quizCount} quiz${attempt.quizCount === 1 ? "" : "zes"} · ${attempt.attemptCount} attempt${attempt.attemptCount === 1 ? "" : "s"}` : ""} · {Number(attempt.score || 0).toLocaleString()} game points</small><strong>{attempt.percentage}/100</strong></span></div>)}</div>}
      {results.topics.length > 0 && <div className="topic-performance"><h3>Performance by topic</h3>{results.topics.map((topic) => <div key={topic.topic}><span>{topic.topic}</span><div><i style={{ width: `${topic.percentage}%` }} /></div><strong>{topic.percentage}%</strong></div>)}</div>}
      {results.hardestQuestions?.length > 0 && <div className="hardest-questions"><h3>Hardest questions</h3><p>Unanswered responses count as incorrect.</p>{results.hardestQuestions.map((question, index) => <article key={question.id}><b>#{index + 1}</b><div><strong>{question.prompt}</strong><span>{question.topic} · {question.correct}/{question.attempts} correct · {question.unanswered} unanswered</span></div><i>{question.percentage}%</i></article>)}</div>}
      <div className="result-table">{results.attempts.length === 0 ? <div className="empty">No completed quiz results yet.</div> : results.attempts.map((attempt) => <article key={attempt.id} className={!attempt.passed ? "support-needed" : ""}><div><h3>{attempt.studentName}</h3><p>{attempt.title} · Attempt {attempt.attemptNo}</p></div><span>{attempt.correctCount}/{attempt.totalQuestions} correct{attempt.unansweredCount ? ` · ${attempt.unansweredCount} unanswered` : ""}</span><strong>{attempt.percentage}/100</strong>{!attempt.passed && <b>Needs support</b>}<button type="button" className="delete-participation" disabled={deletingAttemptId === attempt.id} onClick={() => deleteParticipation(attempt)}>{deletingAttemptId === attempt.id ? "Deleting…" : "Delete participation"}</button></article>)}</div>
    </> : <div className="student-result-list">{results.length === 0 ? <div className="empty">Your completed quizzes will appear here.</div> : results.map((attempt) => <article key={attempt.id}><div><h3>{attempt.title}</h3><p>Attempt {attempt.attemptNo} · {new Date(attempt.completedAt).toLocaleString()}</p></div><span>{attempt.correctCount}/{attempt.totalQuestions} correct</span><strong>{attempt.percentage}/100</strong><div className="student-result-actions"><button className="profile-button" onClick={()=>void showCompletion(attempt)}>Score &amp; position</button><button className="profile-button" onClick={() => openResult(attempt.id)}>Review answers</button></div></article>)}</div>}
  </section>;
}

function QuizCenter({ mode, demo = false }) {
  const [completion,setCompletion]=useState(null),[reviewAttempt,setReviewAttempt]=useState(null);
  const [showCountdown,setShowCountdown]=useState(localStorage.getItem("lw_quiz_countdown")!=="off");
  function changeCountdown(visible){setShowCountdown(visible);localStorage.setItem("lw_quiz_countdown",visible?"on":"off")}

  const roomRef = useRef(null);
  const soundEnabledRef = useRef(localStorage.getItem("lw_quiz_sounds") === "on");
  const [socket, setSocket] = useState(null),
    [message, setMessage] = useState(""),
    [quizzes, setQuizzes] = useState([]),
    [room, setRoom] = useState(null),
    [presence, setPresence] = useState(0),
    [waitingRoomRoster, setWaitingRoomRoster] = useState([]),
    [answerCount, setAnswerCount] = useState({ answered: 0, total: 0, remaining: 0 }),
    [question, setQuestion] = useState(null),
    [seconds, setSeconds] = useState(30),
    [paused, setPaused] = useState(false),
    [submitted, setSubmitted] = useState(false),
    [selectedAnswer, setSelectedAnswer] = useState(null),
    [reveal, setReveal] = useState(null),
    [leaderboard, setLeaderboard] = useState([]),
    [multiAnswer, setMultiAnswer] = useState([]),
    [typedAnswer, setTypedAnswer] = useState(""),
    [soundEnabled, setSoundEnabled] = useState(soundEnabledRef.current),
    [deletingQuizId, setDeletingQuizId] = useState(null),
    [materials, setMaterials] = useState([]),
    [view, setView] = useState("live");
  const [title, setTitle] = useState("DevOps Knowledge Check");
  const [materialId, setMaterialId] = useState("");
  const [questionTimeSeconds, setQuestionTimeSeconds] = useState(30);
  const [navigationMode, setNavigationMode] = useState("manual");
  const [speedScoring, setSpeedScoring] = useState(true);
  const [lifelineLimit, setLifelineLimit] = useState(3);
  const [lifelineLimits, setLifelineLimits] = useState({fifty_fifty:1,free_pass:1,audience:1});
  const [retakeSaving,setRetakeSaving] = useState(null);
  const [lifelines, setLifelines] = useState(null);
  const [lifelineBusy, setLifelineBusy] = useState(false);
  const quizAcademy = useAcademySettings();
  const [startsAt,setStartsAt] = useState("");
  const [quizClock,setQuizClock] = useState(Date.now());
  const [scheduledAt, setScheduledAt] = useState("");
  const [rankingVisibility, setRankingVisibility] = useState("full");
  const [editingQuizId, setEditingQuizId] = useState(null);
  const [questions, setQuestions] = useState([
    { prompt: "", questionType: "single_choice", options: ["", "", "", ""], correctIndex: 0, correctAnswers: [], correctText: "" },
  ]);
  useEffect(()=>{if(demo)return;const clock=setInterval(()=>setQuizClock(Date.now()),1000);const refresh=setInterval(()=>load(),10000);return()=>{clearInterval(clock);clearInterval(refresh)}},[mode,demo]);
  function playSound(kind) {
    if (!soundEnabledRef.current) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const context = new AudioContext(), oscillator = context.createOscillator(), gain = context.createGain();
    oscillator.frequency.value = kind === "reveal" ? 720 : kind === "locked" ? 520 : 320;
    gain.gain.setValueAtTime(.08, context.currentTime); gain.gain.exponentialRampToValueAtTime(.001, context.currentTime + .16);
    oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + .16);
  }
  function toggleSound() {
    const next = !soundEnabled; setSoundEnabled(next); soundEnabledRef.current = next;
    localStorage.setItem("lw_quiz_sounds", next ? "on" : "off"); if (next) playSound("locked");
  }
  function applyJoinedQuiz(result, restored = false) {
    setCompletion(null);setReviewAttempt(null);sessionStorage.removeItem("lw_quiz_result");
    setLifelines(result.liveState?.lifelines ? { ...result.liveState.lifelines, restored: true } : null);
    setRoom(result.quiz);
    roomRef.current = result.quiz;
    sessionStorage.setItem("lw_live_quiz_code", result.quiz.joinCode);
    sessionStorage.setItem("lw_live_quiz_id",String(result.quiz.id));
    if (result.liveState?.question) {
      setQuestion(result.liveState.question);
      setSelectedAnswer(result.liveState.selectedAnswer);
      setMultiAnswer(result.liveState.selectedAnswers || []);
      setTypedAnswer(result.liveState.typedAnswer || "");
      setSubmitted(Boolean(result.liveState.submitted));
      setReveal(result.liveState.correctIndex);
      setPaused(result.liveState.phase === "paused");
      setSeconds(result.liveState.phase === "paused" ? Math.ceil(result.liveState.remainingMs / 1000) : Math.max(0, Math.ceil((result.liveState.question.endsAt - Date.now()) / 1000)));
      setMessage(restored ? "Reconnected to the live quiz." : `Joined ${result.quiz.title}.`);
    } else {
      setQuestion(null);
      setMessage(`${restored ? "Reconnected to" : "Joined"} ${result.quiz.title}. Waiting for the quiz to start.`);
    }
  }
  function leaveQuizRoom(notice = "Returned to the quiz list.") {
    setRoom(null);
    roomRef.current = null;
    setQuestion(null);
    setPresence(0);
    setWaitingRoomRoster([]);
    setAnswerCount({ answered: 0, total: 0, remaining: 0 });
    setPaused(false);
    setSubmitted(false);
    setSelectedAnswer(null);
    setMultiAnswer([]);
    setTypedAnswer("");
    setReveal(null);
    setLeaderboard([]);
    sessionStorage.removeItem("lw_live_quiz_code");sessionStorage.removeItem("lw_live_quiz_id");
    setMessage(notice);
    load();
  }
  const load = () =>
    api(mode === "admin" ? "/admin/quizzes" : "/quizzes/active")
      .then(items=>{setQuizzes(items);const current=roomRef.current;const updated=current&&items.find(item=>item.id===current.id);if(updated)setRoom(previous=>previous?{...previous,scheduledAt:updated.scheduledAt,startsAt:updated.startsAt,scheduleStartedAt:updated.scheduleStartedAt}:previous)})
      .catch((e) => setMessage(e.message));
  useEffect(() => {
    if (demo) {
      setMessage("Connect the backend to host a synchronized live quiz.");
      return;
    }
    load();
    if(mode==='student') {try{const saved=JSON.parse(sessionStorage.getItem("lw_quiz_result")||'null');if(saved&&!sessionStorage.getItem("lw_live_quiz_code"))api(`/student/quiz-completion/${saved.quizId}?attemptId=${saved.attemptId}`).then(data=>{if(!roomRef.current)setCompletion(data)}).catch(()=>sessionStorage.removeItem("lw_quiz_result"))}catch{sessionStorage.removeItem("lw_quiz_result")}}
    if (mode === "admin") api("/staff/learning").then(data => setMaterials(data.modules.flatMap(module => module.materials.map(material => ({ ...material, weekNumber: module.weekNumber }))))).catch(() => {});
    const s = io(socketOrigin, {
      auth: { token: localStorage.getItem("lw_token") },
      autoConnect: true,
    });
    setSocket(s);
    s.on("connect", () => {
      const savedCode = sessionStorage.getItem("lw_live_quiz_code");
      if (!savedCode) return;
      s.emit("quiz:join", { joinCode: savedCode }, (result) => {
        if (result.ok) applyJoinedQuiz(result, true);
        else {
          const savedId=sessionStorage.getItem("lw_live_quiz_id");leaveQuizRoom(result.message||"This quiz room is closed.");
          if(mode==='student'&&savedId)api(`/student/quiz-completion/${savedId}`).then(data=>{if(!roomRef.current){setCompletion(data);setMessage("");if(data.self?.attemptId)sessionStorage.setItem("lw_quiz_result",JSON.stringify({quizId:data.quizId,attemptId:data.self.attemptId}))}}).catch(()=>{});
        }
      });
    });
    s.on("connect_error", () => setMessage("Live quiz server is unavailable."));
    s.on("quiz:presence", (d) => setPresence(d.count));
    s.on("quiz:roster", (d) => setWaitingRoomRoster(d.students || []));
    s.on("quiz:answer-count", setAnswerCount);
    s.on("quiz:lifelines", setLifelines);
    s.on("quiz:schedule", data=>setRoom(current=>current&&Number(current.id)===Number(data.quizId)?{...current,...data}:current));
    s.on("quiz:started", () => setMessage("Quiz started."));
    s.on("quiz:question", (q) => {
      setQuestion(q);
      setPaused(false);
      setReveal(null);
      setSubmitted(false);
      setSelectedAnswer(null);
      setMultiAnswer([]); setTypedAnswer("");
      setSeconds(Math.max(0, Math.ceil((q.endsAt - Date.now()) / 1000)));
      playSound("question");
    });
    s.on("quiz:reveal", (d) => {
      setPaused(false);
      setSeconds(0);
      setReveal(d.correctText ? { correctText: d.correctText } : d.correctAnswers?.length ? d.correctAnswers : d.correctIndex);
      setLeaderboard(d.leaderboard);
      playSound("reveal");
    });
    s.on("quiz:paused", (d) => {
      setPaused(true);
      setSeconds(Math.max(0, Math.ceil(d.remainingMs / 1000)));
      setMessage("Quiz paused by the mentor.");
    });
    s.on("quiz:resumed", (d) => {
      setPaused(false);
      setQuestion(current => current ? { ...current, endsAt: d.endsAt } : current);
      setMessage("Quiz resumed.");
    });
    s.on("quiz:restarted", () => {
      setPaused(false);
      setLeaderboard([]);
      setMessage("Quiz restarted from question one.");
    });
    s.on("quiz:completed", (data) => {
      leaveQuizRoom("");setCompletion(data);setReviewAttempt(null);setView("live");
      if(data.self?.attemptId)sessionStorage.setItem("lw_quiz_result",JSON.stringify({quizId:data.quizId,attemptId:data.self.attemptId}));
    });
    s.on("quiz:closed", (data) => {if(!data.hasResults)leaveQuizRoom(data.message||"The quiz room was closed.")});
    return () => s.disconnect();
  }, [mode, demo]);
  useEffect(() => {
    if (!question || reveal !== null || paused) return;
    const timer = setInterval(
      () =>
        setSeconds(
          Math.max(0, Math.ceil((question.endsAt - Date.now()) / 1000)),
        ),
      250,
    );
    return () => clearInterval(timer);
  }, [question, reveal, paused]);
  function join(joinCode) {
    socket?.emit("quiz:join", { joinCode }, (result) => {
      if (result.ok) {
        applyJoinedQuiz(result);
      } else setMessage(result.message);
    });
  }
  function start() {
    socket?.emit("quiz:start", { quizId: room.id }, (result) =>
      setMessage(result.ok ? "Starting now…" : result.message),
    );
  }
  function leaveWaitingRoom() {
    if (!window.confirm("Leave this quiz waiting room? You can join again before the quiz starts.")) return;
    socket?.emit("quiz:leave", { quizId: room.id }, (result) => {
      if (result.ok) leaveQuizRoom(result.message);
      else setMessage(result.message);
    });
  }
  function togglePause() {
    socket?.emit("quiz:pause", { quizId: room.id }, (result) => {
      if (!result.ok) setMessage(result.message);
    });
  }
  function revealNow() {
    socket?.emit("quiz:reveal-now", { quizId: room.id }, (result) => {
      if (!result.ok) setMessage(result.message);
    });
  }
  function nextQuestion() {
    socket?.emit("quiz:next", { quizId: room.id }, (result) => {
      if (!result.ok) setMessage(result.message);
      else if (result.completed) setMessage("Quiz completed. Final leaderboard is ready.");
    });
  }
  function restartQuiz() {
    if (!window.confirm("Restart this live quiz from question one? All unfinished attempts and answers from this run will be cleared.")) return;
    socket?.emit("quiz:restart", { quizId: room.id }, (result) => {
      if (!result.ok) setMessage(result.message);
    });
  }
  function closeQuizRoom() {
    const started = Boolean(question);
    const warning = started
      ? "Stop this quiz and go back? Current answers will be saved, incomplete questions will count as unanswered, and students will be removed from the room."
      : "Close this quiz room and go back to the quiz list? No result will be created.";
    if (!window.confirm(warning)) return;
    socket?.emit("quiz:close", { quizId: room.id }, (result) => {
      if (!result.ok) setMessage(result.message);
      else if(!result.hasResults)leaveQuizRoom(result.message);
    });
  }
  const currentLifeline = lifelines?.questionId === question?.id ? lifelines?.current : null;
  const freePassLocked = currentLifeline?.type === "free_pass";
  const hiddenOptions = reveal === null ? currentLifeline?.effect?.hiddenIndexes || [] : [];
  useEffect(() => {
    if (!currentLifeline || !question || lifelines?.restored) return;
    const effect = currentLifeline.effect;
    if (currentLifeline.type !== "fifty_fifty") {
      setSelectedAnswer(effect.answerIndex ?? null);
      setMultiAnswer(effect.answerIndexes || []);
      setTypedAnswer(effect.answerText || "");
      setSubmitted(true);
    }
  }, [lifelines, question?.id]);
  function useLifeline(type) {
    if (lifelineBusy || !question || !room) return;
    setLifelineBusy(true);
    socket.timeout(10000).emit("quiz:lifeline", {quizId:room.id,questionId:question.id,type}, (error,result) => {
      setLifelineBusy(false);
      if (error) {setMessage("Connection interrupted. Rejoin the quiz to check whether the lifeline was used."); return;}
      if (!result.ok) {setMessage(result.message);return;}
      if (result.replayed) {
        socket.emit("quiz:join", {joinCode:room.joinCode}, joined => {if(joined.ok) applyJoinedQuiz(joined,true);});
      } else setLifelines(result.lifelines);
      setMessage(type === "fifty_fifty" ? "50:50 removed two wrong answers. Choose from the two remaining options." : type === "free_pass" ? "Free Pass saved the correct answer. No speed bonus is added." : "Audience saved the most popular answer so far. It may be wrong; you can still change it.");
    });
  }
  function answer(answerIndex = null, answerIndexes = multiAnswer, answerText = typedAnswer) {
    if (seconds <= 0 || paused || reveal !== null || freePassLocked || lifelineBusy) return;
    socket.emit(
      "quiz:answer",
      { quizId: room.id, questionId: question.id, answerIndex, answerIndexes, answerText },
      (result) => {
        setSubmitted(result.ok);
        if (result.ok) {
          if (!["typed", "multiple_selection"].includes(question.questionType)) setSelectedAnswer(answerIndex);
          playSound("locked");
        }
        setMessage(result.ok ? `${result.updated ? "Answer updated" : "Answer saved"}. You can change it until time runs out.` : result.message);
      },
    );
  }
  function updateQuestion(qi, field, value, oi) {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i !== qi
          ? q
          : oi === undefined
            ? { ...q, [field]: value }
            : {
                ...q,
                options: q.options.map((o, j) => (j === oi ? value : o)),
              },
      ),
    );
  }
  async function createManual(e) {
    e.preventDefault();
    try {
      const quiz = await api(editingQuizId ? `/admin/quizzes/${editingQuizId}` : "/admin/quizzes", {
        method: editingQuizId ? "PUT" : "POST",
        body: JSON.stringify({ title, materialId, questions, questionTimeSeconds, navigationMode, speedScoring, lifelineLimit, lifelineLimits, scheduledAt: scheduleInstant(scheduledAt,quizAcademy.classTimezone), startsAt: scheduleInstant(startsAt,quizAcademy.classTimezone), rankingVisibility }),
      });
      setMessage(editingQuizId ? quiz.message : `Quiz created. Join code: ${quiz.joinCode}`);
      cancelQuizEdit();
      load();
    } catch (err) {
      setMessage(err.message);
    }
  }
  function cancelQuizEdit() {
    setEditingQuizId(null);
    setTitle("DevOps Knowledge Check");
    setMaterialId("");
    setQuestionTimeSeconds(30);
    setNavigationMode("manual");
    setLifelineLimit(3);
    setLifelineLimits({fifty_fifty:1,free_pass:1,audience:1});
    setSpeedScoring(true); setScheduledAt(""); setStartsAt(""); setRankingVisibility("full");
    setQuestions([{ prompt: "", questionType: "single_choice", options: ["", "", "", ""], correctIndex: 0, correctAnswers: [], correctText: "" }]);
  }
  async function editQuiz(quiz) {
    try {
      const detail = await api(`/admin/quizzes/${quiz.id}`);
      setEditingQuizId(quiz.id);
      setTitle(detail.title);
      setMaterialId(String(detail.materialId || ""));
      setQuestionTimeSeconds(Number(detail.questionTimeSeconds));
      setNavigationMode(detail.navigationMode || "manual");
      setLifelineLimit(Number(detail.lifelineLimit || 0));
      setLifelineLimits(quizLifelineLimits(detail.lifelineLimits,detail.lifelineLimit));
      setSpeedScoring(detail.speedScoring !== false); setScheduledAt(detail.scheduledAt ? scheduleInput(detail.scheduledAt,quizAcademy.classTimezone) : ""); setStartsAt(detail.startsAt ? scheduleInput(detail.startsAt,quizAcademy.classTimezone) : ""); setRankingVisibility(detail.rankingVisibility || "full");
      setQuestions(detail.questions.map(question => ({ prompt: question.prompt, questionType: question.questionType || "single_choice", options: question.options, correctIndex: Number(question.correctIndex), correctAnswers: question.correctAnswers || [], correctText: question.correctText || "" })));
      setMessage(`Editing ${detail.title}.`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) { setMessage(error.message); }
  }
  async function deleteQuiz(quiz) {
    const completedText = quiz.status === "completed" ? " This quiz has completed attempts, and every saved result will be removed." : "";
    if (!window.confirm(`Permanently delete “${quiz.title}”?${completedText} This cannot be undone.`)) return;
    setDeletingQuizId(quiz.id);
    setMessage(`Deleting ${quiz.title}…`);
    try {
      const result = await api(`/admin/quizzes/${quiz.id}`, { method: "DELETE" });
      if (editingQuizId === quiz.id) cancelQuizEdit();
      setMessage(result.message);
      load();
    } catch (error) { setMessage(error.message); }
    finally { setDeletingQuizId(null); }
  }
  async function importCsv(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const quiz = await api(
        `/admin/quizzes/import?title=${encodeURIComponent(title)}&materialId=${encodeURIComponent(materialId)}&questionTimeSeconds=${questionTimeSeconds}&navigationMode=${navigationMode}&lifelineLimit=${lifelineLimit}&lifelineLimits=${encodeURIComponent(JSON.stringify(lifelineLimits))}`,
        { method: "POST", headers: { "Content-Type": "text/csv" }, body: text },
      );
      setMessage(`CSV imported. Join code: ${quiz.joinCode}`);
      load();
    } catch (err) {
      setMessage(err.message);
    }
  }
  async function toggleRetakes(quiz) {
    if(retakeSaving !== null) return;
    setRetakeSaving(quiz.id);
    try {
      const data = await api(`/admin/quizzes/${quiz.id}/settings`, { method: "PATCH", body: JSON.stringify({ allowRetakes: !quiz.allowRetakes }) });
      setQuizzes(current=>current.map(item=>item.id===quiz.id?{...item,allowRetakes:data.allowRetakes}:item));
      setMessage(data.message);
    } catch (error) { setMessage(error.message); }
    finally{setRetakeSaving(null);}
  }
  async function updateQuizLifelineMaxima(quiz,limits) {
    const result=await api(`/admin/quizzes/${quiz.id}/settings`,{method:"PATCH",body:JSON.stringify({lifelineLimits:limits})});
    setQuizzes(current=>current.map(item=>item.id===quiz.id?{...item,lifelineLimits:limits}:item));
    setMessage(result.message);
  }
  async function updateQuizLifelines(quiz,value) {
    const limit=Number(value);
    if(value === "" || !Number.isInteger(limit) || limit<0 || limit>10) {setMessage("Choose a lifeline limit from 0 to 10.");return;}
    if(limit === Number(quiz.lifelineLimit || 0)) return;
    try {const result=await api(`/admin/quizzes/${quiz.id}/settings`,{method:"PATCH",body:JSON.stringify({lifelineLimit:limit})});setMessage(result.message);load();}
    catch(error){setMessage(error.message);load();}
  }
  async function updateQuizTime(quiz, value) {
    const seconds = Number(value);
    if (!Number.isInteger(seconds) || seconds < 5 || seconds > 300) {
      setMessage("Question time must be between 5 and 300 seconds.");
      load();
      return;
    }
    if (seconds === Number(quiz.questionTimeSeconds)) return;
    try {
      const data = await api(`/admin/quizzes/${quiz.id}/settings`, {
        method: "PATCH",
        body: JSON.stringify({ questionTimeSeconds: seconds }),
      });
      setMessage(data.message);
      load();
    } catch (error) { setMessage(error.message); load(); }
  }
  async function updateNavigationMode(quiz, value) {
    if (value === quiz.navigationMode) return;
    try {
      const data = await api(`/admin/quizzes/${quiz.id}/settings`, {
        method: "PATCH",
        body: JSON.stringify({ navigationMode: value }),
      });
      setMessage(data.message);
      load();
    } catch (error) { setMessage(error.message); load(); }
  }
  async function openQuiz(quiz) {
    try {
      if (quiz.status === "completed") await api(`/admin/quizzes/${quiz.id}/reopen`, { method: "POST" });
      join(quiz.joinCode);
      load();
    } catch (error) { setMessage(error.message); }
  }
  if(completion&&view!=="results")return <QuizCompletion result={completion} onBack={()=>{setCompletion(null);sessionStorage.removeItem("lw_quiz_result");load()}} onHistory={()=>{setCompletion(null);setReviewAttempt(null);setView("results")}} onReview={mode==='student'?()=>{setReviewAttempt(completion.self.attemptId);setCompletion(null);setView("results")}:undefined}/>;
  if (demo)
    return (
      <section className="quiz-center">
        <p className="eyebrow">Live quiz</p>
        <h2>Real-time quiz control</h2>
        <div className="quiz-callout">
          Live synchronization needs the Node/Express backend. The offline admin
          preview cannot broadcast questions to students.
        </div>
      </section>
    );
  if (view === "results") return <QuizResults mode={mode} initialAttemptId={reviewAttempt} onLive={() => {setView("live");setReviewAttempt(null)}} />;
  return (
    <section className="quiz-center">
      <div className="quiz-mode-tabs"><button className="active">Live quiz</button><button onClick={() => setView("results")}>Results & history</button></div>
      <div className="quiz-heading">
        <div>
          <p className="eyebrow">Live DevOps quiz</p>
          <h2>
            {mode === "admin"
              ? "Create, host and score in real time"
              : "Join your class quiz"}
          </h2>
        </div>
        <span className="timer-badge">
          {room?.questionTimeSeconds || questionTimeSeconds} sec / question
        </span>
        <button type="button" className="quiz-sound-toggle" onClick={toggleSound}>{soundEnabled ? "🔊 Sound on" : "🔇 Sound off"}</button>
      </div>
      <p className="form-message" role="status" aria-live="polite">{message}</p>
      {!room && mode === "student" && (
        <div className="join-room">
          <input id="quiz-code" placeholder="Enter quiz code" maxLength="8" />
          <button
            className="button primary"
            onClick={() => join(document.getElementById("quiz-code").value)}
          >
            Join live quiz
          </button>
          {quizzes.length > 0 && (
            <div className="active-quizzes">
              Active:{" "}
              {quizzes.map((q) => (
                <button key={q.id} disabled={q.scheduledAt && +new Date(q.scheduledAt)>quizClock} onClick={() => join(q.joinCode)}>
                  {q.title} · {q.joinCode}<QuizScheduleStatus quiz={q}/>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {!room && mode === "admin" && (
        <div className="quiz-admin-grid">
          <form className="quiz-builder" onSubmit={createManual}>
            {editingQuizId && <div className="quiz-edit-banner"><b>Editing saved quiz</b><span>Update the title, timing, questions or correct answers below.</span></div>}
            <label>
              Quiz title
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </label>
            <label>
              Learning material
              <select value={materialId} onChange={(event) => setMaterialId(event.target.value)} required>
                <option value="">Select the material this quiz covers</option>
                {materials.map(material => <option key={material.id} value={material.id}>Week {material.weekNumber} — {material.title}</option>)}
              </select>
              <small>Quiz performance will be reported under this material.</small>
            </label>
            <label>
              Time per question (seconds)
              <input
                type="number"
                min="5"
                max="300"
                step="1"
                value={questionTimeSeconds}
                onChange={(e) => setQuestionTimeSeconds(Number(e.target.value))}
                required
              />
              <small>Choose between 5 seconds and 5 minutes.</small>
            </label>
            <label>
              Quiz navigation
              <select value={navigationMode} onChange={(event) => setNavigationMode(event.target.value)}>
                <option value="manual">Manual — mentor controls the next question</option>
                <option value="automatic">Automatic — moves on after answer reveal</option>
              </select>
              <small>Automatic mode gives the class 4 seconds to review the correct answer.</small>
            </label>
            <label>Total lifelines per learner<input type="number" min="0" max="10" step="1" required value={lifelineLimit} onChange={event => setLifelineLimit(event.target.value === "" ? "" : Number(event.target.value))} /><small>0 disables lifelines. Up to 10 uses per attempt, one per question, before answering. Types may be reused on later questions. Free Pass earns no speed bonus.</small></label>
            <fieldset className="quiz-lifeline-limit-editor"><legend>Maximum uses of each lifeline</legend><LifelineLimitsFields value={lifelineLimits} onChange={setLifelineLimits}/><small>The total limit and these individual maxima both apply. Set a type to 0 to disable it.</small></fieldset>
            <label className="quiz-check-setting"><input type="checkbox" checked={speedScoring} onChange={(event) => setSpeedScoring(event.target.checked)} /> Add a speed bonus to correct answers</label>
<QuizScheduleFields opening={scheduledAt} starting={startsAt} onOpening={setScheduledAt} onStarting={setStartsAt}/>
            <label>
              Student leaderboard privacy
              <select value={rankingVisibility} onChange={(event) => setRankingVisibility(event.target.value)}>
                <option value="full">Show full names</option><option value="initials">Show initials only</option><option value="private">Only show each student their position</option>
              </select>
            </label>
            {questions.map((q, qi) => (
              <fieldset key={qi}>
                <legend>Question {qi + 1}</legend>
                <button type="button" className="remove-question" disabled={questions.length === 1} onClick={() => setQuestions(questions.filter((_, index) => index !== qi))}>Remove question</button>
                <input
                  placeholder="Question"
                  value={q.prompt}
                  onChange={(e) => updateQuestion(qi, "prompt", e.target.value)}
                  required
                />
                <label>Answer type<select value={q.questionType || "single_choice"} onChange={(event) => {
                  const questionType = event.target.value;
                  setQuestions(prev => prev.map((item, index) => index === qi ? { ...item, questionType, options: questionType === "true_false" ? ["True", "False"] : questionType === "typed" ? [] : item.options.length >= 2 ? item.options : ["", "", "", ""] } : item));
                }}><option value="single_choice">One correct option</option><option value="true_false">True or false</option><option value="multiple_selection">Multiple correct options</option><option value="typed">Typed answer</option></select></label>
                {q.questionType === "typed" ? <input placeholder="Accepted answer" value={q.correctText || ""} onChange={(event) => updateQuestion(qi, "correctText", event.target.value)} required /> : q.options.map((o, oi) => (
                  <label className="option-edit" key={oi}>
                    <input
                      type={q.questionType === "multiple_selection" ? "checkbox" : "radio"}
                      name={`correct-${qi}`}
                      checked={q.questionType === "multiple_selection" ? (q.correctAnswers || []).includes(oi) : q.correctIndex === oi}
                      onChange={() => q.questionType === "multiple_selection" ? updateQuestion(qi, "correctAnswers", (q.correctAnswers || []).includes(oi) ? q.correctAnswers.filter(index => index !== oi) : [...(q.correctAnswers || []), oi]) : updateQuestion(qi, "correctIndex", oi)}
                    />
                    <input
                      placeholder={`Option ${oi + 1}`}
                      value={o}
                      onChange={(e) =>
                        updateQuestion(qi, "options", e.target.value, oi)
                      }
                      required
                    />
                  </label>
                ))}
              </fieldset>
            ))}
            <div className="builder-actions">
              <button
                type="button"
                className="button light-border"
                onClick={() =>
                  setQuestions([
                    ...questions,
                    { prompt: "", questionType: "single_choice", options: ["", "", "", ""], correctIndex: 0, correctAnswers: [], correctText: "" },
                  ])
                }
              >
                + Add question
              </button>
              <div className="quiz-save-actions">{editingQuizId && <button type="button" className="button light-border" onClick={cancelQuizEdit}>Cancel edit</button>}<button className="button primary">{editingQuizId ? "Save changes" : "Save quiz"}</button></div>
            </div>
          </form>
          <div className="csv-import">
            <h3>Import questions from CSV</h3>
            <p>
              Columns: question, option 1, option 2, option 3, option 4, correct
              answer number. Select the learning material above before importing.
            </p>
            <pre>question,option1,option2,option3,option4,correctAnswer</pre>
            <label className="button light-border file-button">
              Choose CSV
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => importCsv(e.target.files[0])}
              />
            </label>
          </div>
        </div>
      )}
      {!room && mode === "admin" && quizzes.length > 0 && (
        <div className="quiz-list">
          <h3>Your quizzes</h3>
          {quizzes.map((q) => (
            <article key={q.id}>
              <div>
                <b>{q.title}</b>
                <span>
                  {q.questionCount} questions · {q.lifelineLimit || 0} lifelines · {q.questionTimeSeconds} sec each · {q.navigationMode === "automatic" ? "Automatic" : "Manual"} · Code {q.joinCode}
                </span>
                <small>Material: {q.materialTitle || "Unlinked material"} · {q.speedScoring ? "Speed scoring" : "Equal scoring"} · {q.rankingVisibility === "private" ? "Private ranking" : q.rankingVisibility === "initials" ? "Initials only" : "Full-name ranking"}{q.scheduledAt ? ` · Opens ${new Date(q.scheduledAt).toLocaleString()}` : ""}</small>
              </div>
              <label className="quiz-time-setting">
                Seconds
                <input
                  type="number"
                  min="5"
                  max="300"
                  step="1"
                  defaultValue={q.questionTimeSeconds}
                  disabled={q.status === "live"}
                  aria-label={`Seconds per question for ${q.title}`}
                  onBlur={(e) => updateQuizTime(q, e.target.value)}
                />
              </label>
              <label className="quiz-time-setting">Total lifelines<input key={`${q.id}-${q.lifelineLimit}`} type="number" min="0" max="10" step="1" defaultValue={q.lifelineLimit || 0} disabled={q.status === "live"} aria-label={`Lifelines per learner for ${q.title}`} onBlur={event => updateQuizLifelines(q,event.target.value)} /></label>
              <label className="quiz-navigation-setting">
                Navigation
                <select defaultValue={q.navigationMode || "manual"} disabled={q.status === "live"} onChange={(event) => updateNavigationMode(q, event.target.value)}>
                  <option value="manual">Manual</option>
                  <option value="automatic">Automatic</option>
                </select>
              </label>
              <button
                className="button primary"
                onClick={() => openQuiz(q)}
              >
                {q.status === "completed" ? "Reopen quiz" : "Open lobby"}
              </button>
              <QuizScheduleStatus quiz={q}/><QuizScheduleEditor key={`${q.id}-${q.scheduledAt}-${q.startsAt}`} quiz={q} onSaved={message=>{setMessage(message);load()}}/>
              <QuizLifelineLimits quiz={q} onSave={updateQuizLifelineMaxima}/>
              <div className="quiz-manage-actions"><button type="button" onClick={() => editQuiz(q)} disabled={q.status === "live" || deletingQuizId === q.id}>Edit</button><button type="button" className="delete-quiz" onClick={() => deleteQuiz(q)} disabled={q.status === "live" || deletingQuizId === q.id} aria-label={`Delete ${q.title}${q.status === "completed" ? " and all completed results" : ""}`}>{deletingQuizId === q.id ? "Deleting…" : q.status === "completed" ? "Delete quiz & results" : "Delete"}</button></div>
              <label className="retake-toggle">
                <input type="checkbox" checked={Boolean(q.allowRetakes)} disabled={retakeSaving !== null} onChange={() => toggleRetakes(q)} />
                {retakeSaving === q.id ? "Saving retakes…" : "Allow retakes"}
              </label>
            </article>
          ))}
        </div>
      )}
      {room && !question && (
        <div className="quiz-lobby">
          <span className="live-dot">● LIVE ROOM</span>
          <h3>{room.title}</h3><QuizScheduleStatus quiz={room} hideCountdown={mode==="student"&&!showCountdown}/>{mode==="student"&&<QuizCountdownControl visible={showCountdown} onChange={changeCountdown}/>}
          <strong>{room.joinCode}</strong>
          <p>
            {presence} connected participant{presence === 1 ? "" : "s"}
          </p>
          <p>{room.questionTimeSeconds} seconds per question · {room.navigationMode === "automatic" ? "Automatic navigation" : "Mentor-controlled navigation"}</p>
          {mode === "admin" && (
            <section className="quiz-waiting-roster" aria-label="Waiting room student status">
              <div className="quiz-waiting-roster-heading"><h4>Student waiting room</h4><span>{waitingRoomRoster.filter(student => student.status === "online").length} online · {waitingRoomRoster.length} eligible</span></div>
              {waitingRoomRoster.length ? <ul>{waitingRoomRoster.map(student => <li key={student.id} className={`quiz-roster-${student.status}`}><span className="quiz-roster-dot" aria-hidden="true" /><strong>{student.fullName}</strong><small>{student.status === "online" ? "Online" : student.status === "left" ? "Left waiting room" : "Not joined"}</small></li>)}</ul> : <p className="quiz-roster-empty">No approved students found.</p>}
            </section>
          )}
          {mode === "admin" ? (
            <div className="quiz-lobby-actions"><button className="button gold" onClick={start}>Start quiz for everyone</button><button className="button close-quiz-room" onClick={closeQuizRoom}>Close room &amp; go back</button></div>
          ) : (
            <><div className="quiz-lifelines"><strong>🛟 Quiz lifelines</strong><p>50:50 · ✓ Free Pass · 👥 Audience</p><small>{Number(room.lifelineLimit) > 0 ? `${room.lifelineLimit} uses per attempt. The buttons unlock when a question starts. Use a lifeline before answering.` : "Your instructor has disabled lifelines for this quiz."}</small></div>
            <div className="student-lobby-actions"><p>{room.lifelineLimit || 0} lifelines per attempt. {room.startsAt && !room.scheduleStartedAt ? "The quiz will start automatically at the scheduled time." : "Waiting for your instructor to start…"}</p><button type="button" className="button leave-quiz-room" onClick={leaveWaitingRoom}>Leave quiz room</button></div></>
          )}
        </div>
      )}
      {room && question && (
        <div className={`question-stage ${mode === "student" ? "student-copy-protected" : ""}`} onCopy={mode === "student" ? (event) => event.preventDefault() : undefined} onCut={mode === "student" ? (event) => event.preventDefault() : undefined} onContextMenu={mode === "student" ? (event) => event.preventDefault() : undefined} onDragStart={mode === "student" ? (event) => event.preventDefault() : undefined} onKeyDown={mode === "student" ? (event) => { if ((event.ctrlKey || event.metaKey) && ["a", "c", "x"].includes(event.key.toLowerCase())) event.preventDefault(); } : undefined}>
          {mode==="student"&&<QuizCountdownControl visible={showCountdown} onChange={changeCountdown}/>}
          {(mode!=="student"||showCountdown)&&<><div className="quiz-time-progress" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(100, (seconds / (room.questionTimeSeconds || questionTimeSeconds)) * 100))}%` }} /></div>
          <div className={`countdown ${seconds <= 5 ? "danger" : ""}`}>
            {seconds}
          </div></>}
          <p>
            Question {question.index + 1} of {question.total}
          </p>
          {mode === "admin" && <p className="live-answer-count"><b>{answerCount.answered}</b> of {answerCount.total} students answered · {answerCount.remaining} remaining</p>}
          <h3>{question.prompt}</h3>
          {question.questionType === "typed" ? <div className="typed-answer"><input value={typedAnswer} disabled={mode !== "student" || freePassLocked || lifelineBusy || paused || seconds <= 0 || reveal !== null} onChange={(event) => { setTypedAnswer(event.target.value); setSubmitted(false); }} placeholder="Type your answer" /><button type="button" className="button primary" disabled={freePassLocked || lifelineBusy || !typedAnswer.trim() || paused || seconds <= 0 || reveal !== null} onClick={() => answer(null)}>{submitted ? "Update answer" : "Save answer"}</button>{reveal !== null && <strong>Accepted answer: {reveal.correctText}</strong>}</div> : <div className="answer-grid">
            {question.options.map((o, i) => (
              <button
                key={i}
                hidden={hiddenOptions.includes(i)}
                type="button"
                disabled={mode !== "student" || freePassLocked || lifelineBusy || paused || seconds <= 0 || reveal !== null}
                aria-pressed={question.questionType === "multiple_selection" ? multiAnswer.includes(i) : selectedAnswer === i}
                className={`${(question.questionType === "multiple_selection" ? multiAnswer.includes(i) : selectedAnswer === i) && reveal === null ? "selected" : ""} ${(Array.isArray(reveal) ? reveal.includes(i) : reveal === i) ? "correct" : ""} ${reveal !== null && (question.questionType === "multiple_selection" ? multiAnswer.includes(i) && !reveal.includes(i) : selectedAnswer === i && reveal !== i) ? "incorrect" : ""}`}
                onClick={() => question.questionType === "multiple_selection" ? (setMultiAnswer(current => current.includes(i) ? current.filter(value => value !== i) : [...current, i]), setSubmitted(false)) : answer(i)}
              >
                <b>{String.fromCharCode(65 + i)}</b>
                {o}
              </button>
            ))}
          {question.questionType === "multiple_selection" && <button type="button" className="button primary multi-lock" disabled={freePassLocked || lifelineBusy || !multiAnswer.length || paused || seconds <= 0 || reveal !== null} onClick={() => answer(null)}>{submitted ? "Update selections" : "Save selections"}</button>}</div>}
          {mode === "student" && <div className="quiz-lifelines" aria-label="Quiz lifelines">
            <div><strong>🛟 Lifelines</strong><span>{lifelines?.remaining ?? question.lifelineLimit ?? room.lifelineLimit ?? 0} remaining this attempt</span></div>
            <div className="quiz-lifeline-buttons">{[["fifty_fifty","50:50","Remove two wrong answers"],["free_pass","✓ Free Pass","Save the correct answer"],["audience","👥 Audience","Save the most popular answer so far"]].map(([type,label,help]) => {
              const unsupported = type === "fifty_fifty" ? ["typed","multiple_selection"].includes(question.questionType) || question.options.length !== 4 : type === "audience" && ["typed","multiple_selection"].includes(question.questionType);
              return <button type="button" key={type} title={unsupported ? "Unavailable for this question type" : help} disabled={unsupported || lifelineBusy || submitted || !!currentLifeline || lifelines?.questionId !== question.id || !lifelines?.remaining || (lifelines?.byType?.[type]?.remaining ?? 0) <= 0 || paused || seconds <= 0 || reveal !== null} onClick={() => useLifeline(type)}>{label}<small>{lifelines?.byType?.[type]?.remaining ?? 0} left</small></button>;
            })}</div>
            <small>{Number(question.lifelineLimit ?? room.lifelineLimit ?? 0) === 0 ? "Your instructor has disabled lifelines for this quiz." : currentLifeline ? `Used: ${currentLifeline.type === "fifty_fifty" ? "50:50" : currentLifeline.type === "free_pass" ? "Free Pass" : "Audience"}.` : "One lifeline per question, before answering. Audience may be wrong; ties or no votes cost no use."}</small>
          </div>}

          {mode === "admin" && <div className="mentor-quiz-controls"><span className="navigation-mode-label">{room.navigationMode === "automatic" ? "Automatic navigation" : "Manual navigation"}</span><button type="button" onClick={togglePause} disabled={reveal !== null}>{paused ? "▶ Resume timer" : "Ⅱ Pause timer"}</button><button type="button" onClick={revealNow} disabled={reveal !== null}>Reveal answer</button><button type="button" className="next-question" onClick={nextQuestion} disabled={reveal === null}>{question.index + 1 === question.total ? "Finish quiz" : "Next question →"}</button><button type="button" className="restart-quiz" onClick={restartQuiz}>Restart quiz</button><button type="button" className="stop-quiz" onClick={closeQuizRoom}>Stop quiz &amp; go back</button></div>}
          <p>
            {mode !== "student"
              ? reveal !== null ? `Correct answer revealed. ${room.navigationMode === "automatic" ? "The next question will open automatically." : "Move on when the class is ready."}` : paused ? "Timer paused. Student answers are temporarily locked." : "Students are answering now."
              : reveal !== null
                ? question.questionType === "typed" ? `Accepted answer: ${reveal.correctText}.` : question.questionType === "multiple_selection" ? "The correct selections are highlighted in green." : selectedAnswer === null ? `Time is up. The correct answer is ${String.fromCharCode(65 + reveal)}.` : selectedAnswer === reveal ? "Correct — well done!" : `Incorrect. The correct answer is ${String.fromCharCode(65 + reveal)}.`
                : paused
                  ? "The mentor has paused this question."
                : submitted
                  ? question.questionType === "typed" ? "Answer saved. You can update it before time runs out." : question.questionType === "multiple_selection" ? "Selections saved. You can update them before time runs out." : `Answer ${String.fromCharCode(65 + selectedAnswer)} selected. You can change it before time runs out.`
                  : seconds === 0
                    ? "Time is up."
                    : "Choose one answer."}
          </p>
        </div>
      )}
      {leaderboard.length > 0 && (
        <div className="leaderboard">
          <h3>Leaderboard</h3>
          {leaderboard.map((p, i) => (
            <div key={p.studentId}>
              <b>#{p.position || i + 1}</b>
              <span className="live-leaderboard-name">{p.fullName}{mode === "admin" && (() => { const status = waitingRoomRoster.find(student => Number(student.id) === Number(p.studentId))?.status || "unknown"; return <i className={`leaderboard-presence-dot ${status}`} title={status === "online" ? "Connected" : status === "left" ? "Disconnected" : "Connection status unavailable"} aria-label={status === "online" ? "Connected" : status === "left" ? "Disconnected" : "Connection status unavailable"} />; })()}</span>
              <span className="leaderboard-result"><small>{p.correctCount}/{p.totalQuestions} correct · {Number(p.score || 0).toLocaleString()} game points</small><strong>{p.totalQuestions ? Math.round(p.correctCount * 100 / p.totalQuestions) : 0}/100</strong></span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function reportDate(value, includeTime = false) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", includeTime
    ? { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
    : { day: "numeric", month: "short", year: "numeric" });
}

function readableStatus(value) {
  return value ? value.replaceAll("_", " ") : "Not started";
}

function LearnerProfilePanel({ studentId, onClose, onDeleted }) {
  const [report, setReport] = useState(null);
  const [message, setMessage] = useState("Loading learner report…");
  const [deleting, setDeleting] = useState(false);
  useEffect(() => {
    let live=true;setReport(null);setMessage("Loading learner report…");
    const load=()=>api(`/staff/students/${studentId}/profile`)
      .then(data=>{if(live){setReport(data);setMessage("")}})
      .catch(error=>{if(live)setMessage(error.message)});
    void load();const timer=setInterval(load,60000);window.addEventListener("focus",load);
    return()=>{live=false;clearInterval(timer);window.removeEventListener("focus",load)};
  }, [studentId]);

  function downloadCsv() {
    const escape = (value) => {
      const text = String(value ?? "");
      const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safe.replaceAll('"', '""')}"`;
    };
    const rows = [
      ["Livingworth Academy learner report"],
      ["Learner", report.student.fullName], ["Email", report.student.email], ["Account status",report.student.accountStatus], ["Last signed in",report.student.lastSignedInAt||"Not recorded"], ["Overall score",report.scores.overallScore??"Not assessed"], ["Quiz score",report.scores.quizScore??"Not assessed"], ["Class activity score",report.scores.activityScore??"Not assessed"], ["Assignment score",report.scores.assignmentScore??"Not assessed"], ["Attendance score",report.scores.attendanceScore??"Not assessed"], ["Probation started",report.probation.onProbation?report.probation.startedAt:""], ["Probation deadline",report.probation.onProbation?report.probation.dueAt:""], ["Overall standing", report.standing.label],
      ["Attendance", `${report.attendance.summary.percentage}%`], ["Materials completed", `${report.materials.summary.done}/${report.materials.summary.total}`],
      ["Quiz average", `${report.quizzes.summary.average}%`], ["Overdue assignments", report.assignments.summary.overdue], [],
      ["Registration details"], ["Phone", report.student.phone], ["Location", [report.student.stateCity, report.student.country].filter(Boolean).join(", ")],
      ["Employment/Study", report.student.employmentStatus], ["Education", report.student.educationalLevel], ["Learning mode", report.student.learningMode],
      ["Tech experience", report.student.techExperience], ["Registered", reportDate(report.student.createdAt)], [],
      ["Learning materials"], ["Week", "Module", "Material", "Type", "Progress", "Last updated"],
      ...report.materials.items.map((item) => [item.weekNumber, item.moduleTitle, item.title, item.materialType, readableStatus(item.status), reportDate(item.updatedAt, true)]), [],
      ["Attendance records"], ["Date", "Status", "Note"],
      ...report.attendance.records.map((item) => [reportDate(item.sessionDate), readableStatus(item.status), item.note]), [],
      ["Quiz attempts"], ["Quiz", "Attempt", "Score", "Completed"],
      ...report.quizzes.attempts.map((item) => [item.title, item.attemptNo, `${item.percentage}%`, reportDate(item.completedAt, true)]), [],
      ["Class activity attempts"], ["Week","Activity","Attempt","Score","Completed"],
      ...report.classActivities.attempts.map(item=>[item.weekNumber,item.title,item.attemptNo,`${item.percentage}/100`,reportDate(item.completedAt,true)]), [],
      ["Assignments"], ["Week", "Assignment", "Status", "Score", "Due", "Feedback"],
      ...report.assignments.items.map((item) => [item.weekNumber, item.title, item.overdue ? "Overdue" : readableStatus(item.status), item.score == null ? "" : `${item.score}/${item.maxScore}`, reportDate(item.dueAt, true), item.feedback])
    ];
    const blob = new Blob([rows.map((row) => row.map(escape).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${report.student.fullName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-learner-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function deleteStudent() {
    const studentName = report.student.fullName;
    const confirmed = window.confirm(
      `Permanently delete ${studentName}? This will also delete their attendance, quiz attempts, submissions and learning progress. This cannot be undone.`
    );
    if (!confirmed) return;

    setDeleting(true);
    setMessage("");
    try {
      const result = await api(`/admin/students/${studentId}`, { method: "DELETE" });
      onDeleted(result.message);
    } catch (error) {
      setMessage(error.message);
      setDeleting(false);
    }
  }

  return <div className="learner-report-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="learner-report" role="dialog" aria-modal="true" aria-labelledby="learner-report-name">
      {!report ? <div className="progress-loading">{message}</div> : <>
        <header className="learner-report-head">
          <div className="learner-profile-identity"><ProfileAvatar user={report.student} className="student-avatar"/><div><p className="eyebrow">Complete learner profile</p><h2 id="learner-report-name">{report.student.fullName}</h2><p>{report.student.email} · {report.student.phone || "No phone"}</p></div></div>
          <div className="learner-report-actions"><button className="button light-border" onClick={downloadCsv}>Download CSV</button><button className="button primary" onClick={() => window.print()}>Print / Save PDF</button><button className="learner-report-close" aria-label="Close learner report" onClick={onClose}>×</button></div>
        </header>
        <StudentAccountDetails report={report}/><StudentScoreDetails report={report}/>
        <div className={`learner-standing ${report.standing.tone}`}><div><span>Overall standing</span><strong>{report.standing.label}</strong></div><p>{report.standing.reasons.join(" · ")}</p></div>
        <div className="learner-report-metrics">
          <article><span>Attendance</span><strong>{report.attendance.summary.percentage}%</strong><small>{report.attendance.summary.attended} of {report.attendance.summary.counted} attended</small></article>
          <article><span>Material progress</span><strong>{report.materials.summary.percentage}%</strong><small>{report.materials.summary.done} of {report.materials.summary.total} done</small></article>
          <article><span>Quiz average</span><strong>{report.quizzes.summary.average}%</strong><small>{report.quizzes.summary.attempts} completed attempt{report.quizzes.summary.attempts === 1 ? "" : "s"}</small></article>
          <article><span>Overdue work</span><strong>{report.assignments.summary.overdue}</strong><small>{report.assignments.summary.completed} of {report.assignments.summary.total} completed</small></article>
        </div>

        <section className="learner-report-section"><h3>Registration details</h3><div className="learner-detail-grid">{[
          ["Full name", report.student.fullName], ["First name", report.student.firstName], ["Last name", report.student.lastName], ["Email", report.student.email], ["Phone", report.student.phone], ["Gender", report.student.gender],
          ["Location", [report.student.stateCity, report.student.country].filter(Boolean).join(", ")], ["Employment/Study", report.student.employmentStatus],
          ["Education", report.student.educationalLevel], ["Course", report.student.courseChoice], ["Learning mode", report.student.learningMode],
          ["Tech experience", report.student.techExperience], ["Experience level", report.student.experienceLevel], ["Learning goal", report.student.learningGoal]
        ].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value || "—"}</strong></div>)}</div></section>

        <section className="learner-report-section"><div className="report-section-head"><h3>Learning materials</h3><div className="report-key"><span>{report.materials.summary.done} done</span><span>{report.materials.summary.inProgress} in progress</span><span>{report.materials.summary.notStarted} not started</span></div></div>
          {report.materials.items.length === 0 ? <p className="progress-empty">No published materials yet.</p> : <div className="learner-report-table material-report-table"><b>Material</b><b>Week</b><b>Progress</b>{report.materials.items.map((item) => <div className="report-table-row" key={item.materialId}><span><strong>{item.title}</strong><small>{item.moduleTitle} · {readableStatus(item.materialType)}</small></span><span>Week {item.weekNumber}</span><i className={`material-progress-status ${item.status}`}>{readableStatus(item.status)}</i></div>)}</div>}
        </section>

        <div className="learner-report-columns">
          <section className="learner-report-section"><h3>Attendance</h3><div className="report-key"><span>{report.attendance.summary.present} present</span><span>{report.attendance.summary.late} late</span><span>{report.attendance.summary.absent} absent</span><span>{report.attendance.summary.excused} excused</span></div>
            {report.attendance.records.length === 0 ? <p className="progress-empty">No attendance has been recorded.</p> : <div className="compact-report-list">{report.attendance.records.map((item) => <article key={`${item.sessionDate}-${item.markedAt}`}><div><strong>{reportDate(item.sessionDate)}</strong><small>{item.note || "No note"}</small></div><i className={`report-status ${item.status}`}>{readableStatus(item.status)}</i></article>)}</div>}
          </section>
          <section className="learner-report-section"><h3>Quiz performance</h3>
            {report.quizzes.weakestTopics.length > 0 && <div className="weak-topic-list"><b>Materials to revisit</b>{report.quizzes.weakestTopics.map((topic) => <div key={topic.topic}><span>{topic.topic}</span><strong>{topic.percentage}%</strong></div>)}</div>}
            {report.quizzes.attempts.length === 0 ? <p className="progress-empty">No completed quiz attempts.</p> : <div className="compact-report-list">{report.quizzes.attempts.map((item) => <article key={item.id}><div><strong>{item.title}</strong><small>Attempt {item.attemptNo} · {reportDate(item.completedAt)}</small></div><b>{item.percentage}%</b></article>)}</div>}
          </section>
        </div>

        <StudentClassActivityDetails report={report}/>
        <section className="learner-report-section"><h3>Assignments and feedback</h3>
          {report.assignments.items.length === 0 ? <p className="progress-empty">No published assignments yet.</p> : <div className="learner-report-table assignment-report-table"><b>Assignment</b><b>Status</b><b>Score</b><b>Feedback</b>{report.assignments.items.map((item) => <div className="report-table-row" key={item.assignmentId}><span><strong>{item.title}</strong><small>Week {item.weekNumber} · Due {reportDate(item.dueAt, true)}</small></span><i className={`report-status ${item.overdue ? "overdue" : item.status || "not_started"}`}>{item.overdue ? "Overdue" : readableStatus(item.status)}</i><span>{item.score == null ? "—" : `${item.score}/${item.maxScore}`}</span><span>{item.feedback || "No feedback yet"}</span></div>)}</div>}
        </section>

        <section className="learner-report-section"><h3>Recent activity and notifications</h3>
          {report.activity.length === 0 ? <p className="progress-empty">No recent notifications.</p> : <div className="activity-report-list">{report.activity.map((item) => <article key={item.id}><b>{item.category}</b><div><strong>{item.title}</strong><p>{item.message}</p></div><time>{reportDate(item.createdAt, true)}</time></article>)}</div>}
        </section>
        {onDeleted && <section className="learner-delete-zone"><div><h3>Delete student account</h3><p>Permanently remove this student and all of their attendance, quizzes, submissions and progress records.</p>{message && <p className="learner-delete-error">{message}</p>}</div><button className="button learner-delete-button" disabled={deleting} onClick={deleteStudent}>{deleting ? "Deleting…" : "Delete student"}</button></section>}
      </>}
      {!report && <button className="learner-report-close loading-close" aria-label="Close learner report" onClick={onClose}>×</button>}
    </section>
  </div>;
}

function StudentDirectory({ demo = false, canDelete = false, canManageClassReps = false }) {
  const [cohort, setCohort] = useState("");
  const academy = useAcademySettings();
  const [students, setStudents] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [search, setSearch] = useState("");
  const [learningMode, setLearningMode] = useState("");
  const [country, setCountry] = useState("");
  const [message, setMessage] = useState(demo ? "Connect the backend to view live student profiles." : "Loading students…");
  function load() {
    if (demo) return;
    api("/staff/students").then((data) => { setStudents(data); setMessage(""); }).catch((error) => setMessage(error.message));
  }
  useEffect(() => {load();if(demo)return;const timer=setInterval(load,60000);window.addEventListener("focus",load);return()=>{clearInterval(timer);window.removeEventListener("focus",load)}}, [demo]);
  const classRepCount = students.filter((student) => student.isClassRep).length;
  async function setClassRep(student, enabled) {
    if (!window.confirm(`${enabled ? "Appoint" : "Remove"} ${student.fullName} ${enabled ? "as a class representative" : "from the class-rep position"}?`)) return;
    try {
      const result = await api(`/admin/students/${student.id}/class-rep`, { method: "PATCH", body: JSON.stringify({ enabled }) });
      setMessage(result.message); await load();
    } catch (error) { setMessage(error.message); }
  }
  const countries = [...new Set(students.map((student) => student.country).filter(Boolean))].sort();
  const modes = [...new Set(students.map((student) => student.learningMode).filter(Boolean))].sort();
  const query = search.trim().toLowerCase();
  const filtered = students.filter((student) => {
    const searchable = `${student.fullName} ${student.email} ${student.phone || ""} ${student.stateCity || ""} ${student.country || ""}`.toLowerCase();
    return (!cohort || student.cohort === cohort) && (!query || searchable.includes(query)) && (!learningMode || student.learningMode === learningMode) && (!country || student.country === country);
  });
  return <section className="student-directory">
    <div className="directory-heading"><div><p className="eyebrow">Student records</p><h2>Student directory</h2><p>Find a learner and open their complete registration and performance profile.</p>{canManageClassReps && <small className="class-rep-limit">Class representatives: <b>{classRepCount}/{academy.classRepLimit}</b> appointed. They can mark attendance only.</small>}</div><strong>{students.length}<span>approved student{students.length === 1 ? "" : "s"}</span></strong></div>
    <div className="directory-filters"><label>Cohort<select value={cohort} onChange={e=>setCohort(e.target.value)}><option value="">All cohorts</option><option value="B">Cohort B</option><option value="C">Cohort C</option></select></label>
      <label>Search<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, email, phone or city" /></label>
      <label>Country<select value={country} onChange={(event) => setCountry(event.target.value)}><option value="">All countries</option>{countries.map((value) => <option key={value}>{value}</option>)}</select></label>
      <label>Learning mode<select value={learningMode} onChange={(event) => setLearningMode(event.target.value)}><option value="">All learning modes</option>{modes.map((value) => <option key={value}>{value}</option>)}</select></label>
      {(search || country || learningMode) && <button type="button" className="text-btn" onClick={() => { setSearch(""); setCountry(""); setLearningMode(""); }}>Clear filters</button>}
    </div>
    {message && <p className="form-message" role="status">{message}</p>}
    {!message && <p className="directory-result-count">Showing {filtered.length} of {students.length} students</p>}
    <div className="directory-grid">{!message && filtered.length === 0 ? <div className="empty">No students match these filters.</div> : filtered.map((student) => <article key={student.id}>
      <div className="directory-card-head"><ProfileAvatar user={student} className="student-avatar"/><div><h3>{student.fullName}</h3><p>{student.email}</p></div><div className="directory-card-badges"><b className="status">Cohort {student.cohort}</b><StudentAccountBadge student={student}/>{student.isClassRep&&<b className="status class-rep">Class rep</b>}</div></div>
      <div className="student-facts"><span><small>Phone</small><b>{student.phone || "Not provided"}</b></span><span><small>Location</small><b>{[student.stateCity, student.country].filter(Boolean).join(", ") || "Not provided"}</b></span><span><small>Learning mode</small><b>{student.learningMode || "Not provided"}</b></span><span><small>Current status</small><b>{student.employmentStatus || "Not provided"}</b></span><span><small>Education</small><b>{student.educationalLevel || "Not provided"}</b></span><span><small>Tech experience</small><b>{student.techExperience || student.experienceLevel || "Not provided"}</b></span></div>
      <StudentDirectorySummary student={student}/>
      <button type="button" className="button primary full" onClick={() => setSelectedId(student.id)}>View full profile</button>{canManageClassReps && <button type="button" className="button light-border full" disabled={!student.isClassRep && classRepCount >= academy.classRepLimit} onClick={() => setClassRep(student, !student.isClassRep)}>{student.isClassRep ? "Remove class rep" : "Appoint class rep"}</button>}
    </article>)}</div>
    {selectedId && <LearnerProfilePanel studentId={selectedId} onClose={() => setSelectedId(null)} onDeleted={canDelete ? (notice) => { setSelectedId(null); setMessage(notice); load(); } : undefined} />}
  </section>;
}

function OverallLeaderboard({ demo = false }) {
  const [cohort, setCohort] = useState("");
  const [data, setData] = useState(null);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState(demo ? "Connect the backend to view the live leaderboard." : "Loading academy leaderboard…");
  useEffect(() => {
    if (!demo) api(`/staff/overall-leaderboard?cohort=${cohort}`).then((result) => { setData(result); setMessage(""); }).catch((error) => setMessage(error.message));
  }, [demo, cohort]);
  if (!data) return <section className="overall-leaderboard"><div className="progress-loading">{message}</div></section>;
  const ranks = new Map(data.leaderboard.map((student, index) => [student.id, student.overallScore == null ? null : index + 1]));
  const query = search.trim().toLowerCase();
  const students = data.leaderboard.filter((student) => !query || `${student.fullName} ${student.email}`.toLowerCase().includes(query));
  const grade = (score) => score == null ? "—" : `${score}/100`;
  return <section className="overall-leaderboard">
    <div className="overall-leaderboard-heading"><div><p className="eyebrow">Academy performance</p><h2>Overall leaderboard</h2><p>Quiz, class activity, assignment and attendance results combined into one transparent score.</p></div><strong>{data.summary.classAverage == null ? "—" : `${data.summary.classAverage}/100`}<span>class average</span></strong></div>
    <div className="overall-summary"><article><span>Approved students</span><strong>{data.summary.students}</strong></article><article><span>Students with results</span><strong>{data.summary.ranked}</strong></article><article><span>Scoring categories</span><strong>4</strong></article></div>
    <details className="leaderboard-method"><summary>How the overall score is calculated</summary><ul><li><b>Quiz:</b> {data.scoring.quiz}.</li><li><b>Class Activity:</b> {data.scoring.activity}.</li><li><b>Assignments:</b> {data.scoring.assignment}.</li><li><b>Attendance:</b> {data.scoring.attendance}.</li><li><b>Overall:</b> {data.scoring.overall}. Students with fewer than four categories are marked provisional and ranked after complete records.</li></ul></details>
    <label className="leaderboard-search">Cohort<select value={cohort} onChange={e=>setCohort(e.target.value)}><option value="">All cohorts</option><option value="B">Cohort B</option><option value="C">Cohort C</option></select></label><label className="leaderboard-search">Find student<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or email…" /></label>
    <p className="directory-result-count">Showing {students.length} of {data.leaderboard.length} students</p>
    {students.length === 0 ? <div className="empty">No students match this search.</div> : <div className="overall-leaderboard-table">
      <div className="overall-table-head"><span>Rank</span><span>Student</span><span>Quiz grade</span><span>Class Activity grade</span><span>Assignment grade</span><span>Attendance</span><span>Overall</span></div>
      {students.map((student) => <article key={student.id}>
        <b className={`overall-rank rank-${ranks.get(student.id)}`}>{ranks.get(student.id) ? `#${ranks.get(student.id)}` : "—"}</b>
        <div className="overall-student"><strong>{student.fullName}</strong><small>{student.email}</small><em>{student.categoriesCounted === 4 ? "Complete · 4/4 categories" : `Provisional · ${student.categoriesCounted}/4 categories`}</em></div>
        <span data-label="Quiz">{grade(student.quizScore)}<small>{student.quizCount} quiz{student.quizCount === 1 ? "" : "zes"}</small></span>
        <span data-label="Class Activity">{grade(student.activityScore)}<small>{student.activityCount} activit{student.activityCount === 1 ? "y" : "ies"}</small></span>
        <span data-label="Assignments">{grade(student.assignmentScore)}<small>{student.assignmentCount} graded</small></span>
        <span data-label="Attendance">{grade(student.attendanceScore)}<small>{student.attendanceCount} session{student.attendanceCount === 1 ? "" : "s"}</small></span>
        <strong className="overall-grade">{grade(student.overallScore)}</strong>
      </article>)}
    </div>}
  </section>;
}

function StudentOverallLeaderboard({ user }) {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("Loading leaderboard…");
  useEffect(() => {
    api("/student/overall-leaderboard").then((result) => { setData(result); setMessage(""); }).catch((error) => setMessage(error.message));
  }, []);
  if (!data) return <section className="overall-leaderboard student-overall-leaderboard"><div className="progress-loading">{message}</div></section>;
  const ownBelowTopTen = data.currentStudent?.rank > 10;
  const grade = (score) => score == null ? "—" : `${score}/100`;
  const renderRow = (student) => <article key={`${student.id}-${student.rank}`} className={student.isCurrentStudent ? "current-student-rank" : ""}>
    <b className={`overall-rank rank-${student.rank}`}>#{student.rank}</b>
    <div className="overall-student"><strong>{student.isCurrentStudent ? `${student.fullName} (You)` : student.fullName}</strong>{student.isCurrentStudent && <small>{user.email}</small>}<em>{student.categoriesCounted === 4 ? "Complete · 4/4 categories" : `Provisional · ${student.categoriesCounted}/4 categories`}</em></div>
    <span data-label="Quiz">{grade(student.quizScore)}<small>{student.quizCount} quiz{student.quizCount === 1 ? "" : "zes"}</small></span>
    <span data-label="Class Activity">{grade(student.activityScore)}<small>{student.activityCount} activit{student.activityCount === 1 ? "y" : "ies"}</small></span>
        <span data-label="Assignments">{grade(student.assignmentScore)}<small>{student.assignmentCount} graded</small></span>
    <span data-label="Attendance">{grade(student.attendanceScore)}<small>{student.attendanceCount} session{student.attendanceCount === 1 ? "" : "s"}</small></span>
    <strong className="overall-grade">{grade(student.overallScore)}</strong>
  </article>;
  return <section className="overall-leaderboard student-overall-leaderboard">
    <div className="overall-leaderboard-heading"><div><p className="eyebrow">Academy performance</p><h2>Student leaderboard</h2><p>See the top 10 and your own position across quizzes, class activities, assignments and attendance.</p></div><strong>{data.currentStudent ? `#${data.currentStudent.rank}` : "—"}<span>your position</span></strong></div>
    <details className="leaderboard-method"><summary>How the overall score is calculated</summary><ul><li><b>Quiz:</b> {data.scoring.quiz}.</li><li><b>Class Activity:</b> {data.scoring.activity}.</li><li><b>Assignments:</b> {data.scoring.assignment}.</li><li><b>Attendance:</b> {data.scoring.attendance}.</li><li><b>Overall:</b> {data.scoring.overall}.</li></ul></details>
    {!data.topTen.length ? <div className="empty">No ranked results are available yet.</div> : <div className="overall-leaderboard-table">
      <div className="overall-table-head"><span>Rank</span><span>Student</span><span>Quiz grade</span><span>Class Activity grade</span><span>Assignment grade</span><span>Attendance</span><span>Overall</span></div>
      {data.topTen.map(renderRow)}
      {ownBelowTopTen && <><div className="leaderboard-hidden-ranks" aria-label={`${data.hiddenCount} hidden leaderboard position${data.hiddenCount === 1 ? "" : "s"}`}><span aria-hidden="true">•••</span><strong>{data.hiddenCount ? `${data.hiddenCount} private position${data.hiddenCount === 1 ? "" : "s"}` : "Private positions"}</strong><small>Student identities below the top 10 are hidden.</small></div>{renderRow(data.currentStudent)}</>}
    </div>}
    {!data.currentStudent && data.topTen.length > 0 && <p className="form-message">Complete a quiz, class activity, assignment or attendance record to receive a leaderboard position.</p>}
  </section>;
}

function StaffAnalyticsOverview({ onNavigate, onViewLearner, demo = false }) {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState(demo ? "Connect the backend to view live cohort insights." : "Loading cohort insights…");
  useEffect(() => {
    if (!demo) api("/staff/dashboard").then((result) => { setData(result); setMessage(""); }).catch((error) => setMessage(error.message));
  }, [demo]);
  if (!data) return <section className="staff-analytics"><div className="progress-loading">{message}</div></section>;
  const { metrics } = data;
  return <section className="staff-analytics">
    <div className="staff-metrics">
      <button onClick={() => onNavigate("Attendance")}><span>30-day attendance</span><strong>{metrics.attendanceRate}%</strong><small>{metrics.todayMarked} of {metrics.students} marked today</small></button>
      <button onClick={() => onNavigate("Live quiz")}><span>Quiz average</span><strong>{metrics.quizAverage}%</strong><small>{metrics.quizAttempts} completed attempt{metrics.quizAttempts === 1 ? "" : "s"}</small></button>
      <button onClick={() => onNavigate("Assignments")}><span>Outstanding work</span><strong>{metrics.outstanding}</strong><small>{metrics.overdue} currently overdue</small></button>
      <article><span>Learners needing attention</span><strong>{data.attention.length}</strong><small>Attendance, quizzes and deadlines</small></article>
    </div>
    <div className="staff-overview-grid">
      <section className="learner-support-card"><div className="staff-section-title"><div><span>Learner support</span><h2>Needs attention</h2></div><button onClick={() => onNavigate("Attendance")}>View attendance</button></div>
        {data.attention.length === 0 ? <p className="progress-empty">No learners are currently flagged.</p> : data.attention.slice(0, 6).map((learner) => <article key={learner.id}><span className="student-avatar">{learner.fullName[0]}</span><div><h3>{learner.fullName}</h3><p>{learner.reasons.join(" · ")}</p></div>{onViewLearner && <button className="profile-button" onClick={() => onViewLearner(learner.id)}>Open profile</button>}</article>)}
      </section>
      <div className="staff-side-stack">
        <section><div className="staff-section-title"><div><span>Quiz insight</span><h2>Materials needing review</h2></div></div>{data.weakestTopics.length === 0 ? <p className="progress-empty">Material insights will appear after quiz attempts.</p> : data.weakestTopics.map((topic) => <article className="topic-insight" key={topic.topic}><span>{topic.topic}</span><b>{topic.percentage}%</b></article>)}</section>
        <section><div className="staff-section-title"><div><span>Quick actions</span><h2>Run the programme</h2></div></div><div className="staff-quick-actions"><button onClick={() => onNavigate("Attendance")}>Mark attendance</button><button onClick={() => onNavigate("Announcements")}>Post update</button><button onClick={() => onNavigate("Learning")}>Manage learning</button><button onClick={() => onNavigate("Live quiz")}>Open quizzes</button></div></section>
      </div>
    </div>
    <section className="recent-staff-activity"><div className="staff-section-title"><div><span>Recent activity</span><h2>Latest announcements</h2></div><button onClick={() => onNavigate("Announcements")}>View all</button></div>{data.announcements.length === 0 ? <p className="progress-empty">No announcements published yet.</p> : data.announcements.map((item) => <article key={item.id}><b>{item.category}</b><span>{item.title}</span><small>{new Date(item.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</small></article>)}</section>
  </section>;
}

function AdminDashboard({ user, logout }) {
  const savedDemo = () =>
    JSON.parse(localStorage.getItem("lw_demo_students") || "null") ||
    demoStudents;
  const [active, setActive] = usePortalSection("admin", user.mustChangePassword ? "Security" : "Overview");
  const [students, setStudents] = useState(user.demo ? savedDemo() : []);
  const [mentors, setMentors] = useState([]);
  const [applicationSummary, setApplicationSummary] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    expelled: 0,
  });
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [cohortFilter, setCohortFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [selectedApplicant, setSelectedApplicant] = useState(null);
  const [profileStudentId, setProfileStudentId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [message, setMessage] = useState(
    user.demo
      ? "Offline preview: changes are stored only in this browser."
      : "",
  );
  const loadApplications = () => {
    if (user.demo) {
      const all = savedDemo();
      const filtered = all.filter(
        (student) =>
          (!statusFilter || student.status === statusFilter) &&
          (!cohortFilter || (student.cohort || "B") === cohortFilter) &&
          (!search || `${student.fullName} ${student.email} ${student.phone}`.toLowerCase().includes(search.toLowerCase())),
      );
      setStudents(filtered);
      setApplicationSummary({
        total: all.length,
        pending: all.filter((student) => student.status === "pending").length,
        approved: all.filter((student) => student.status === "approved").length,
        rejected: all.filter((student) => student.status === "rejected").length,
        expelled: all.filter((student) => student.status === "expelled").length,
      });
      setPagination({ page: 1, pages: 1, total: filtered.length });
      return;
    }
    const params = new URLSearchParams({ page: String(page) });
    if (cohortFilter) params.set("cohort", cohortFilter);
    if (statusFilter) params.set("status", statusFilter);
    if (search) params.set("search", search);
    api(`/admin/students?${params}`)
      .then((data) => {
        setStudents(data.students);
        setApplicationSummary(data.summary);
        setPagination(data.pagination);
      })
      .catch((e) => setMessage(e.message));
  };
  useEffect(loadApplications, [page, statusFilter, search, cohortFilter]);
  useEffect(() => {
    if (!user.demo) api("/admin/mentors").then(setMentors).catch((e) => setMessage(e.message));
  }, []);
  async function decide(student, status, reason = "") {
    if (user.demo) {
      const all = savedDemo();
      const next = all.map((s) => (s.id === student.id ? { ...s, status, rejectionReason: reason } : s));
      localStorage.setItem("lw_demo_students", JSON.stringify(next));
      setMessage(`Demo student ${status}. This change is local only.`);
      setSelectedApplicant(null);
      loadApplications();
      return;
    }
    try {
      const data = await api(`/admin/students/${student.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, rejectionReason: reason }),
      });
      setMessage(data.message);
      setSelectedApplicant(null);
      setRejectionReason("");
      loadApplications();
    } catch (e) {
      setMessage(e.message);
    }
  }
  async function expelStudent(student) {
    const reason = window.prompt(`Enter the reason for expelling ${student.fullName}. This is required for the academy record.`);
    if (reason === null) return;
    if (!reason.trim()) {
      setMessage("Add a reason before expelling this student.");
      return;
    }
    if (!window.confirm(`Expel ${student.fullName}? They will be logged out, blocked from signing in and excluded from all future notifications. Their academic records will be retained.`)) return;
    try {
      const data = await api(`/admin/students/${student.id}/expel`, {
        method: "PATCH",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      setMessage(data.message);
      setSelectedApplicant(null);
      loadApplications();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function reinstateStudent(student) {
    if (!window.confirm(`Reinstate ${student.fullName}? They will be able to sign in and receive notifications again.`)) return;
    try {
      const data = await api(`/admin/students/${student.id}/reinstate`, { method: "PATCH" });
      setMessage(data.message);
      setSelectedApplicant(null);
      loadApplications();
    } catch (error) {
      setMessage(error.message);
    }
  }

  function confirmDecision(student, status) {
    const action = status === "approved" ? "approve" : "return to pending review";
    if (window.confirm(`Are you sure you want to ${action} ${student.fullName}?`)) {
      decide(student, status);
    }
  }
  async function exportApplications() {
    try {
      const params = new URLSearchParams();
      if (cohortFilter) params.set("cohort", cohortFilter);
    if (statusFilter) params.set("status", statusFilter);
      if (search) params.set("search", search);
      const response = await fetch(`/api/admin/students/export?${params}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("lw_token")}` },
      });
      if (!response.ok) throw new Error("Could not export applications.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `livingworth-applications-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setMessage(error.message);
    }
  }
  async function addMentor(e) {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      const data = await api("/admin/mentors", {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      setMessage(data.message);
      form.reset();
      api("/admin/mentors").then(setMentors);
    } catch (err) {
      setMessage(err.message);
    }
  }
  async function resetUserPassword(userId, fullName) {
    const password = window.prompt(`Enter a temporary password for ${fullName}. It must contain at least 8 characters.`);
    if (password === null) return;
    try {
      const data = await api(`/admin/users/${userId}/password`, { method: "PATCH", body: JSON.stringify({ password }) });
      setMessage(data.message);
    } catch (error) { setMessage(error.message); }
  }
  const applications = (
    <section className="application-manager">
      <div className="cohort-toolbar"><label>View cohort<select value={cohortFilter} onChange={e => {setCohortFilter(e.target.value);setPage(1);}}><option value="">All cohorts</option><option value="B">Cohort B · existing students</option><option value="C">Cohort C · new intake</option></select></label><p>Manage intake availability and the cohort for new applications in Settings → Academy &amp; contact.</p></div>
      <div className="application-metrics">
        {[
          ["All", applicationSummary.total, ""],
          ["Pending", applicationSummary.pending, "pending"],
          ["Approved", applicationSummary.approved, "approved"],
          ["Rejected", applicationSummary.rejected, "rejected"],
          ["Expelled", applicationSummary.expelled, "expelled"],
        ].map(([label, count, value]) => (
          <button
            key={label}
            className={statusFilter === value ? "active" : ""}
            onClick={() => { setStatusFilter(value); setPage(1); }}
          >
            <span>{label}</span><strong>{count}</strong>
          </button>
        ))}
      </div>
      <div className="application-toolbar">
        <form onSubmit={(event) => { event.preventDefault(); setSearch(searchInput.trim()); setPage(1); }}>
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search name, email or phone"
            aria-label="Search applications"
          />
          <button className="button primary">Search</button>
          {search && <button type="button" className="text-btn" onClick={() => { setSearch(""); setSearchInput(""); setPage(1); }}>Clear</button>}
        </form>
        <button className="button light-border" onClick={exportApplications} disabled={user.demo}>
          Export CSV
        </button>
      </div>
      <div className="student-list application-list">
        {students.length === 0 ? (
          <div className="empty">No applications match this view.</div>
        ) : students.map((student) => (
          <article key={student.id}>
            <ProfileAvatar user={student} className="student-avatar"/>
            <div className="student-info">
              <h3>{student.fullName}</h3>
              <p>{student.email} · {student.phone || "No phone"}</p>
              <small>Cohort {student.cohort || "B"} · {student.courseChoice || "DevOps Engineering"} · Applied {student.createdAt ? new Date(student.createdAt).toLocaleDateString() : "recently"}</small>
              {student.cohort==="C" && <p>{student.learningMode} · {student.applicationFee == null ? "Fee to be confirmed" : naira(student.applicationFee)}</p>}
            </div>
            <b className={`status ${student.status}`}>{student.status}</b>
            <button className="profile-button" onClick={() => { setSelectedApplicant(student); setRejectionReason(student.rejectionReason || ""); }}>
              View application
            </button>
          </article>
        ))}
      </div>
      {pagination.pages > 1 && (
        <nav className="application-pagination" aria-label="Application pages">
          <button disabled={pagination.page === 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
          <span>Page {pagination.page} of {pagination.pages}</span>
          <button disabled={pagination.page === pagination.pages} onClick={() => setPage((value) => value + 1)}>Next</button>
        </nav>
      )}
      {selectedApplicant && (
        <div className="applicant-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedApplicant(null); }}>
          <section className="applicant-panel" role="dialog" aria-modal="true" aria-labelledby="applicant-name">
            <div className="applicant-panel-head">
              <div><p className="eyebrow">Student application</p><h2 id="applicant-name">{selectedApplicant.fullName}</h2></div>
              <button aria-label="Close application" onClick={() => setSelectedApplicant(null)}>×</button>
            </div>
            <b className={`status ${selectedApplicant.status}`}>{selectedApplicant.status}</b>
            <div className="applicant-profile">
              {[
                ["Email", selectedApplicant.email], ["Phone", selectedApplicant.phone],
                ["Gender", selectedApplicant.gender], ["Location", [selectedApplicant.stateCity, selectedApplicant.country].filter(Boolean).join(", ")],
                ["Employment/Study", selectedApplicant.employmentStatus], ["Education", selectedApplicant.educationalLevel],
                ["Course", selectedApplicant.courseChoice], ["Learning mode", selectedApplicant.learningMode], ["Quoted course fee", selectedApplicant.applicationFee == null ? "Not recorded" : naira(selectedApplicant.applicationFee)],
                ["Tech experience", selectedApplicant.techExperience], ["Applied", selectedApplicant.createdAt ? new Date(selectedApplicant.createdAt).toLocaleString() : "—"],
              ].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value || "—"}</strong></div>)}
            </div>
            {selectedApplicant.rejectionReason && selectedApplicant.status === "rejected" && (
              <div className="rejection-record"><b>Rejection reason</b><p>{selectedApplicant.rejectionReason}</p></div>
            )}
            {selectedApplicant.expelledReason && selectedApplicant.status === "expelled" && (
              <div className="expulsion-record"><b>Expulsion reason</b><p>{selectedApplicant.expelledReason}</p><small>Expelled {selectedApplicant.expelledAt ? new Date(selectedApplicant.expelledAt).toLocaleString() : "recently"}</small></div>
            )}
            {selectedApplicant.status === "pending" ? (
            <div className="applicant-decisions">
                <button className="button approve-button" onClick={() => confirmDecision(selectedApplicant, "approved")}>Approve application</button>
                <label>Reason for rejection<textarea value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} maxLength="500" placeholder="Explain why this application is not being approved." /></label>
                <button className="button reject-button" disabled={!rejectionReason.trim()} onClick={() => { if (window.confirm(`Reject ${selectedApplicant.fullName}'s application?`)) decide(selectedApplicant, "rejected", rejectionReason); }}>Reject application</button>
              </div>
            ) : (
              <div className="approved-account-actions">
                {selectedApplicant.status === "expelled" ? (
                  <button className="button approve-button full" disabled={user.demo} onClick={() => reinstateStudent(selectedApplicant)}>Reinstate student</button>
                ) : (
                  <>
                    <button className="button light-border full" onClick={() => confirmDecision(selectedApplicant, "pending")}>Return to pending review</button>
                    {selectedApplicant.status === "approved" && <>
                      <button className="button light-border full" disabled={user.demo} onClick={() => { setProfileStudentId(selectedApplicant.id); setSelectedApplicant(null); }}>View progress report</button>
                      <button className="button primary full" onClick={() => resetUserPassword(selectedApplicant.id, selectedApplicant.fullName)}>Set temporary password</button>
                      <button className="button expel-button full" disabled={user.demo} onClick={() => expelStudent(selectedApplicant)}>Expel student</button>
                    </>}
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </section>
  );
  return (
    <PortalShell role="admin" user={user} active={active} items={portalItems.admin} onSelect={setActive} logout={logout} forceSecurity={user.mustChangePassword}>
        {active === "About & Help" && <AboutHelp role="admin"/>}
      {active === "Calendar" && <LearningCalendar onNavigate={setActive} demo={user.demo}/> }
        {user.demo && (
          <div className="demo-banner">
            <b>Offline demo mode</b>
            <span>
              These sample records and approvals exist only in this browser.
            </span>
          </div>
        )}
        <p className="form-message success">{message}</p>
        {active === "Overview" && <StaffAnalyticsOverview onNavigate={setActive} onViewLearner={user.demo ? null : setProfileStudentId} demo={user.demo} />}
        {active === "Applications" && applications}
        {active === "Profile requests" && <AdminProfileRequests />}
        {active === "Students" && <StudentDirectory demo={user.demo} canDelete={!user.demo} canManageClassReps={!user.demo} />}
        {active === "Certificates" && <StaffCertificates demo={user.demo} />}
        {active === "Leaderboard" && <OverallLeaderboard demo={user.demo} />}
        {active === "Stories" && <StaffStoriesCenter demo={user.demo} />}
        {active === "Announcements" && <AnnouncementsCenter mode="staff" demo={user.demo} />}
        {active === "Mentors" &&
          (user.demo ? (
            <div className="empty">
              Connect the backend to manage mentor accounts.
            </div>
          ) : (
            <div className="mentor-admin">
              <form className="form" onSubmit={addMentor}>
                <h2>Add a mentor</h2>
                <label>
                  Full name
                  <input name="fullName" required />
                </label>
                <label>
                  Email address
                  <input name="email" type="email" required />
                </label>
                <label>
                  Phone number
                  <input name="phone" />
                </label>
                <label>
                  Temporary password
                  <PasswordInput name="password" minLength="8" autoComplete="new-password" />
                </label>
                <button className="button primary">
                  Create mentor account
                </button>
              </form>
              <div className="student-list">
                <h2>Mentor team</h2>
                {mentors.length === 0 ? (
                  <div className="empty">No mentors added yet.</div>
                ) : (
                  mentors.map((m) => (
                    <article key={m.id}>
                      <span className="student-avatar">{m.fullName[0]}</span>
                      <div className="student-info">
                        <h3>{m.fullName}</h3>
                        <p>
                          {m.email} · {m.phone || "No phone"}
                        </p>
                      </div>
                      <b className="status approved">active</b>
                      <button className="profile-button" onClick={() => resetUserPassword(m.id, m.fullName)}>Reset password</button>
                    </article>
                  ))
                )}
              </div>
            </div>
          ))}
        {active === "Attendance" && (
          <AttendanceCenter mode="staff" demo={user.demo} />
        )}{" "}
        {active === "Learning" && <LearningCenter mode="staff" demo={user.demo} />}
        {active === "Class Activity" && <ClassActivityCenter mode="admin" demo={user.demo} />}
        {active === "Assignments" && <AssignmentsCenter staff demo={user.demo} />}
        {active === "Projects" && <ProjectsCenter staff demo={user.demo} />}
        {active === "Live class" && <LiveClassCenter mode="staff" user={user} demo={user.demo} />}
        {active === "Live quiz" && <QuizCenter mode="admin" demo={user.demo} />}
        {active === "Settings" && <AdminSettings demo={user.demo} onNavigate={setActive} />}
        {active === "Security" && <SecurityCenter role="admin" currentEmail={user.email} demo={user.demo} />}
        {profileStudentId && <LearnerProfilePanel studentId={profileStudentId} onClose={() => setProfileStudentId(null)} onDeleted={(notice) => { setProfileStudentId(null); setMessage(notice); loadApplications(); }} />}
    </PortalShell>
  );
}

function MentorDashboard({ user, logout }) {
  const [active, setActive] = usePortalSection("mentor", user.mustChangePassword ? "Security" : "Overview"),
    [message, setMessage] = useState(""),
    [profileStudentId, setProfileStudentId] = useState(null);
  return (
    <PortalShell role="mentor" user={user} active={active} items={portalItems.mentor} onSelect={setActive} logout={logout} forceSecurity={user.mustChangePassword}>
        {active === "About & Help" && <AboutHelp role="mentor"/>}
      {active === "Calendar" && <LearningCalendar onNavigate={setActive}/> }
        <p className="form-message">{message}</p>
        {active === "Overview" && <StaffAnalyticsOverview onNavigate={setActive} onViewLearner={setProfileStudentId} />}
        {active === "Announcements" && <AnnouncementsCenter mode="staff" />}
        {active === "Stories" && <StaffStoriesCenter />}
        {active === "Security" && <SecurityCenter role="mentor" currentEmail={user.email} />}
        {active === "Students" && <StudentDirectory />}
        {active === "Certificates" && <StaffCertificates />}
        {active === "Leaderboard" && <OverallLeaderboard />}
        {active === "Attendance" && <AttendanceCenter mode="staff" />}
        {active === "Learning" && <LearningCenter mode="staff" />}
        {active === "Class Activity" && <ClassActivityCenter mode="admin" />}
        {active === "Assignments" && <AssignmentsCenter staff />}
        {active === "Projects" && <ProjectsCenter staff />}
        {active === "Live class" && <LiveClassCenter mode="staff" user={user} />}
        {active === "Live quiz" && <QuizCenter mode="admin" />}
        {profileStudentId && <LearnerProfilePanel studentId={profileStudentId} onClose={() => setProfileStudentId(null)} />}
    </PortalShell>
  );
}

export default function App() {
  const academy=useAcademySettings();
  const query = new URLSearchParams(window.location.search);
  const resetToken = query.get("reset") || "";
  const verificationNumber = query.get("verify") || "";
  const [page, setPage] = useState(resetToken ? "reset-password" : verificationNumber ? "verify-certificate" : ["/apply", "/register"].includes(window.location.pathname.replace(/\/$/, "")) ? "register" : isNative ? "mobile-welcome" : "home");
  useEffect(()=>applyPageSeo(page),[page]);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState("");
  const [restoreVersion,setRestoreVersion]=useState(0);
  const [picturePromptDismissed, setPicturePromptDismissed] = useState(false);
  useEffect(() => {
    const changed = (event) => setUser(current => current && String(current.id) === String(event.detail.userId) ? {...current, profilePicture:event.detail.profilePicture} : current);
    window.addEventListener("lw-profile-picture-changed", changed);
    return () => window.removeEventListener("lw-profile-picture-changed", changed);
  }, []);
  const navigate = (p) => {
    if (window.location.search) window.history.replaceState({}, "", window.location.pathname);
    if (p === "register") window.history.replaceState({}, "", "/apply");
    else if (["/apply", "/register"].includes(window.location.pathname)) window.history.replaceState({}, "", "/");
    setPage(p);
    scrollTo(0, 0);
  };
  const onLogin = (u) => {
    setPicturePromptDismissed(false);
    setUser(u);
    setPage("dashboard");
  };
  const logout = async () => {
    if (user?.role === "student") await stopPhonePush(user.id);
    localStorage.removeItem("lw_token");
    localStorage.removeItem("lw_demo_admin");
    setUser(null);
    setPage(isNative ? "mobile-welcome" : "home");
    window.history.replaceState({}, "", "/");
  };
  useEffect(() => {
    const expired = (event) => { setUser(null); setAuthNotice(event.detail); setPage("student-login"); };
    window.addEventListener("lw-session-expired", expired);
    return () => window.removeEventListener("lw-session-expired", expired);
  }, []);
  useEffect(() => {
    if (resetToken || verificationNumber) { setLoading(false); return; }
    if (import.meta.env.DEV && localStorage.getItem("lw_demo_admin")) {
      setUser({
        id: "demo-admin",
        fullName: "Livingworth Administrator",
        email: "admin@livingworthacademy.com",
        role: "admin",
        status: "approved",
        demo: true,
      });
      setPage("dashboard");
      setLoading(false);
      return;
    }
    if (!import.meta.env.DEV) localStorage.removeItem("lw_demo_admin");
    // A saved biometric account must not silently restore a persisted app session.
    const saved = isNative ? savedBiometric() : null;
    if (saved) { localStorage.removeItem('lw_token'); setPage(`${saved.portal}-login`); setLoading(false); return; }
    const token = localStorage.getItem("lw_token");
    if (token) {
      const controller=new AbortController();
      api("/auth/me",{signal:controller.signal})
        .then((u) => {
          if(controller.signal.aborted)return;
          if(!u?.id||!['student','mentor','admin'].includes(u.role))throw new Error('Unable to verify the saved session.');
          setUser(u);
          setPage("dashboard");
        })
        .catch((error) => {
          if(controller.signal.aborted)return;
          if(sessionRestoreAction(error)==='retry'){setPage('session-unavailable');return;}
          localStorage.removeItem("lw_token");setAuthNotice(error.message);
          setPage(window.location.pathname.startsWith('/portal/student/')?'student-login':'staff-login');
        })
        .finally(() => {if(!controller.signal.aborted)setLoading(false)});
      return()=>controller.abort();
    } else setLoading(false);
  }, [restoreVersion]);
  if (loading)
    return <div className="loading">Loading Livingworth Academy…</div>;
  if(page==='session-unavailable')return <main className="mobile-welcome"><BrandLogo alt={academy.academyName}/><h1>We couldn’t reconnect</h1><p>Your saved sign-in is still on this device. Check your connection and try again.</p><button className="button primary" onClick={()=>{setLoading(true);setRestoreVersion(v=>v+1)}}>Retry connection</button><button className="button light-border" onClick={()=>void logout()}>Sign out</button></main>;
  if (page === "mobile-welcome") return (
    <main className="mobile-welcome">
      <BrandLogo alt="Livingworth Academy" />
      <h1>Sign in to {academy.academyName}</h1>
      <p>Your classes, learning materials and academy tools in one place.</p>
      <button className="button primary" onClick={() => navigate("student-login")}>Student sign in</button>
      <button className="button" onClick={() => navigate("staff-login")}>Staff sign in</button>
      <button className="mobile-explore" onClick={() => navigate("home")}>Explore the academy</button>
    </main>
  );
  if (page === "verify-certificate") return <CertificateVerification navigate={navigate} initialNumber={verificationNumber} />;
  if (page === "register" && !academy.registrationOpen) return <main className="mobile-welcome"><h1>Applications are currently closed</h1><p>Contact the academy for the next intake. Thank you.</p>{academy.supportEmail && <a href={`mailto:${academy.supportEmail}`}>Email the academy</a>}<button className="button" onClick={() => navigate("home")}>Back to homepage</button></main>;
  if (page === "register") return <Register navigate={navigate} />;
  if (page === "forgot-password") return <ForgotPassword navigate={navigate} />;
  if (page === "reset-password") return <ResetPassword navigate={navigate} token={resetToken} />;
  if (page === "student-login")
    return <Login portal="student" navigate={navigate} onLogin={onLogin} notice={authNotice} />;
  if (["staff-login", "mentor-login", "admin-login"].includes(page))
    return <Login portal="staff" navigate={navigate} onLogin={onLogin} notice={authNotice} />;
  if (page === "dashboard" && user) {
    if (user.role === "student" && !user.demo && !user.mustChangePassword && !user.profilePicture && !picturePromptDismissed)
      return <ProfilePictureWelcome user={user} onContinue={() => setPicturePromptDismissed(true)} logout={logout}/>;
    if (user.role === "admin")
      return <AdminDashboard user={user} logout={logout} />;
    if (user.role === "mentor")
      return <MentorDashboard user={user} logout={logout} />;
    return <><PushLifecycle user={user}/><StudentDashboard user={user} logout={logout} /></>;
  }
  return <Home navigate={navigate} />;
}
import AssignmentMarkdown, { AssignmentInstructions } from './AssignmentMarkdown';
