import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Mail,
  Send,
  CheckCircle2,
  ShieldCheck,
  FileText,
  ArrowLeft,
  MapPin,
  Phone,
  Clock,
  HelpCircle,
  BookOpen,
  BarChart3,
  Lock,
  Layers,
  GraduationCap,
  Timer,
  Sparkles,
  Award,
  TrendingUp,
  Linkedin,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card } from '@/components/common/Card';
import { Input } from '@/components/common/Input';
import { Button } from '@/components/common/Button';
import { notifySuccess } from '@/store/toastStore';

const ABOUT_FEATURES = [
  {
    icon: Timer,
    title: 'Realistic Mock Examinations',
    description:
      'Full-length timed exams with randomized question ordering, server-synced deadlines, and configurable negative marking.',
  },
  {
    icon: BookOpen,
    title: 'Topic-Wise Practice Drills',
    description:
      'Focused module tests with instant feedback and clear Markdown, SQL, Python, and KaTeX explanations.',
  },
  {
    icon: Layers,
    title: '9 Interactive Question Formats',
    description:
      'Single-choice, multi-select, true/false, fill-in-the-blank, code-based MCQ, scenario, image, passage, and matching.',
  },
  {
    icon: BarChart3,
    title: 'Actionable Score Analytics',
    description:
      'Visual accuracy charts, domain-level breakdowns, and full answer-review history after every completed attempt.',
  },
  {
    icon: Lock,
    title: 'Strict Answer-Key Security',
    description:
      'Private answer keys remain locked on the server, and active attempts stay pinned to the exact test version started.',
  },
  {
    icon: GraduationCap,
    title: 'Structured Certification Tracks',
    description:
      'Organized modules and practice paths mapped directly to official certification exam objectives and domains.',
  },
];

const HERO_HIGHLIGHTS = [
  {
    icon: Timer,
    title: 'Timed Mock Exams',
    subtitle: 'Real exam pacing & pressure',
  },
  {
    icon: Layers,
    title: '9 Question Formats',
    subtitle: 'Code, scenario, matching & more',
  },
  {
    icon: BarChart3,
    title: 'Domain Analytics',
    subtitle: 'Pinpoint weak topics fast',
  },
  {
    icon: TrendingUp,
    title: 'Detailed Explanations',
    subtitle: 'Learn the why behind every answer',
  },
];

const CREATOR_PROFILE = {
  initials: 'NP',
  imageUrl: '/images/naveen.png',
  name: 'Naveen P N',
  role: 'Founder & Lead Certification Trainer',
  linkedin: 'https://www.linkedin.com/in/naveen-pn/',
  phone: '+91 95355 84691',
  phoneHref: 'tel:+919535584691',
  email: 'naveenpn.trainer@gmail.com',
  bio: 'After mentoring hundreds of engineers through cloud and data engineering certifications, I saw firsthand how hard it was to find structured, reliable mock exams with clear explanations. CertiPro was built to give every learner a distraction-free, exam-authentic platform to practice with confidence.',
};

function RevealOnScroll({ children, delay = 0, className = '' }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;

    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.unobserve(node);
        }
      },
      { threshold: 0.12 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
      className={`reveal-item ${visible ? 'reveal-visible' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

export function AboutPage() {
  const [creatorImgError, setCreatorImgError] = useState(false);

  return (
    <div className="w-full">
      {/* Section 1: Hero / About CertiPro (White) */}
      <section className="bg-hero-grid relative overflow-hidden bg-white py-14 sm:py-20">
        <div
          aria-hidden="true"
          className="animate-float-slow pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full bg-primary-200/35 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="animate-float-delayed pointer-events-none absolute -bottom-20 left-1/4 h-64 w-64 rounded-full bg-indigo-100/60 blur-3xl"
        />

        <div className="container-page relative">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <RevealOnScroll className="space-y-5 lg:col-span-7">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3.5 py-1 text-xs font-semibold text-primary-700 ring-1 ring-inset ring-primary-200/60">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                About CertiPro
              </span>

              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.12]">
                Smarter Certification Preparation, Built for Real-World Mastery
              </h1>

              <p className="max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                CertiPro helps you prepare for technical and cloud certifications with exam-authentic
                mock tests, focused module drills, and clear topic-level performance analytics.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link to="/certificates">
                  <Button size="lg" className="transition-transform duration-200 hover:-translate-y-0.5">
                    Explore Certificates
                  </Button>
                </Link>
                <Link to="/contact">
                  <Button
                    variant="secondary"
                    size="lg"
                    className="transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    Contact Support
                  </Button>
                </Link>
              </div>
            </RevealOnScroll>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-5">
              {HERO_HIGHLIGHTS.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <RevealOnScroll key={item.title} delay={idx * 90}>
                    <div className="group rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-card backdrop-blur-sm transition-all duration-300 hover:-translate-y-1.5 hover:border-primary-300 hover:shadow-card-hover">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary-600 transition-all duration-300 group-hover:-rotate-3 group-hover:scale-110 group-hover:bg-primary-600 group-hover:text-white">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h2 className="mt-3 text-sm font-bold text-slate-900">{item.title}</h2>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.subtitle}</p>
                    </div>
                  </RevealOnScroll>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: OUR STORY (Light Grey) */}
      <section className="w-full border-y border-slate-200/80 bg-slate-100/80 py-14 sm:py-16">
        <div className="container-page max-w-5xl space-y-10">
          <RevealOnScroll className="mx-auto max-w-2xl space-y-2 text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-primary-600">OUR STORY</p>
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Why we created CertiPro
            </h2>
          </RevealOnScroll>

          <div className="grid gap-8 lg:grid-cols-5 lg:items-center">
            <RevealOnScroll className="space-y-4 lg:col-span-3">
              <div className="space-y-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                <p>
                  Preparing for technical and cloud certifications often means juggling outdated
                  PDFs, scattered question lists, and unreliable mock tests that neither mirror real
                  exam pressure nor explain why an answer is right.
                </p>
                <p>
                  We created CertiPro to replace guesswork with structure. Every certificate,
                  module, practice test, and mock examination is modeled as a versioned
                  specification validated before publication—so learners get accurate questions,
                  fair server-enforced timing, and crystal-clear feedback on where to improve next.
                </p>
              </div>
            </RevealOnScroll>

            <RevealOnScroll delay={120} className="lg:col-span-2">
              <Card className="space-y-4 border-slate-200/90 bg-white p-6 transition-all duration-300 hover:-translate-y-1.5 hover:border-primary-200 hover:shadow-card-hover">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                  What Sets CertiPro Apart
                </h3>
                <ul className="space-y-3 text-sm text-slate-700">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" />
                    <span>Version-pinned attempts so scoring keys never shift mid-exam.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" />
                    <span>Server-authoritative timers, scoring, and negative-marking rules.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" />
                    <span>Detailed post-exam analytics and full answer review for every attempt.</span>
                  </li>
                </ul>
              </Card>
            </RevealOnScroll>
          </div>
        </div>
      </section>

      {/* Section 3: PLATFORM FEATURES (White) */}
      <section className="w-full bg-white py-14 sm:py-16">
        <div className="container-page max-w-5xl space-y-8">
          <RevealOnScroll className="mx-auto max-w-2xl space-y-2 text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-primary-600">
              PLATFORM FEATURES
            </p>
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Everything you need to prepare
            </h2>
            <p className="text-sm text-slate-600 sm:text-base">
              Designed from the ground up to support focused daily practice and realistic
              full-length mock examinations.
            </p>
          </RevealOnScroll>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {ABOUT_FEATURES.map((feature, idx) => {
              const Icon = feature.icon;
              return (
                <RevealOnScroll key={feature.title} delay={idx * 80}>
                  <Card className="group h-full space-y-3 border-slate-200/90 bg-white p-6 transition-all duration-300 hover:-translate-y-1.5 hover:border-primary-300 hover:shadow-card-hover">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50 text-primary-600 transition-all duration-300 group-hover:-rotate-3 group-hover:scale-110 group-hover:bg-primary-600 group-hover:text-white">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="text-base font-bold text-slate-900 transition-colors group-hover:text-primary-700">
                      {feature.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-slate-600">{feature.description}</p>
                  </Card>
                </RevealOnScroll>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 4: MEET ONE OF THE CREATORS (Light Grey) */}
      <section className="w-full border-t border-slate-200/80 bg-slate-100/80 py-14 sm:py-16">
        <div className="container-page space-y-8">
          <RevealOnScroll className="mx-auto max-w-2xl space-y-2 text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-primary-600">
              MEET ONE OF THE CREATORS
            </p>
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Built for learners, by learners.
            </h2>
          </RevealOnScroll>

          <RevealOnScroll delay={120}>
            <div className="group w-full rounded-2xl bg-slate-900 p-6 text-white shadow-elevated transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl sm:p-10">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8">
                <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl border-2 border-white/15 bg-primary-600 shadow-md transition-transform duration-300 group-hover:-rotate-2 group-hover:scale-105 sm:h-28 sm:w-28">
                  {!creatorImgError ? (
                    <img
                      src={CREATOR_PROFILE.imageUrl}
                      alt={CREATOR_PROFILE.name}
                      onError={() => setCreatorImgError(true)}
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-2xl font-extrabold text-white">
                      {CREATOR_PROFILE.initials}
                    </div>
                  )}
                </div>
                <div className="flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-xl font-bold text-white sm:text-2xl">{CREATOR_PROFILE.name}</h3>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-0.5 text-xs font-semibold text-primary-300">
                      <Award className="h-3.5 w-3.5" aria-hidden="true" />
                      {CREATOR_PROFILE.role}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
                    {CREATOR_PROFILE.bio}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <a
                      href={CREATOR_PROFILE.linkedin}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg bg-[#0A66C2] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#004182]"
                    >
                      <Linkedin className="h-3.5 w-3.5" aria-hidden="true" />
                      LinkedIn
                    </a>
                    <a
                      href={`mailto:${CREATOR_PROFILE.email}`}
                      className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/20"
                    >
                      <Mail className="h-3.5 w-3.5 text-primary-300" aria-hidden="true" />
                      {CREATOR_PROFILE.email}
                    </a>
                    <a
                      href={CREATOR_PROFILE.phoneHref}
                      className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/20"
                    >
                      <Phone className="h-3.5 w-3.5 text-primary-300" aria-hidden="true" />
                      {CREATOR_PROFILE.phone}
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </RevealOnScroll>
        </div>
      </section>
    </div>
  );
}

const contactSchema = z.object({
  name: z.string().min(2, 'Enter your full name'),
  email: z.string().email('Enter a valid email address'),
  subject: z.string().min(4, 'Enter a subject'),
  message: z.string().min(10, 'Message must be at least 10 characters'),
});

const SUPPORT_EMAIL = 'abhilashbadiger0000@gmail.com';

const CONTACT_INFO_ITEMS = [
  {
    icon: Mail,
    label: 'Email / Gmail',
    value: SUPPORT_EMAIL,
    href: `mailto:${SUPPORT_EMAIL}`,
  },
  {
    icon: Phone,
    label: 'Mobile / WhatsApp',
    value: '+91 95355 84691',
    href: 'tel:+919535584691',
  },
  {
    icon: Linkedin,
    label: 'LinkedIn',
    value: 'linkedin.com/in/naveen-pn',
    href: 'https://www.linkedin.com/in/naveen-pn/',
    external: true,
  },
  {
    icon: MapPin,
    label: 'Location',
    value: 'Bengaluru, Karnataka, India',
  },
  {
    icon: Clock,
    label: 'Support Hours',
    value: 'Mon – Sat, 9:30 AM – 6:30 PM IST',
  },
];

function formatISTTimestamp(date = new Date()) {
  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
  return `${formatted} (IST)`;
}

function buildMailtoHref({ name, email, subject, message }) {
  const submittedAt = formatISTTimestamp();
  const body = `Name: ${name}\nEmail: ${email}\nSubmitted At: ${submittedAt}\n\n${message}`;
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`[CertiPro Support] ${subject}`)}&body=${encodeURIComponent(body)}`;
}

export function ContactPage() {
  const [submittedData, setSubmittedData] = useState(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(contactSchema) });

  const onSubmit = async (values) => {
    let saved = false;
    let emailed = false;

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      if (response.ok) {
        const result = await response.json();
        saved = Boolean(result?.saved);
        emailed = Boolean(result?.emailed);
      }
    } catch {
      // Serverless endpoint unavailable in plain Vite dev; fall back to mailto.
    }

    setSubmittedData({ ...values, saved, emailed });
    notifySuccess(
      emailed ? 'Message sent' : 'Inquiry ready',
      emailed
        ? `Your message was sent to ${SUPPORT_EMAIL}.`
        : saved
          ? `Saved to support queue. You can also email ${SUPPORT_EMAIL} directly.`
          : `Could not send automatically. Use "Open in Email App" to email ${SUPPORT_EMAIL}.`
    );
    reset();
  };

  return (
    <div className="container-page max-w-5xl space-y-8 py-12">
      <div className="max-w-2xl space-y-2">
        <span className="inline-flex items-center rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700">
          Support &amp; Inquiries
        </span>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Contact CertiPro Support
        </h1>
        <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
          Have questions about certification tracks, enrollments, or technical issues? Reach out
          directly or send us a message and we&apos;ll get back to you promptly.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-5 lg:items-start">
        {/* Left Column: Contact Details */}
        <aside className="rounded-2xl bg-slate-900 p-6 text-white shadow-elevated sm:p-8 lg:col-span-2">
          <div className="space-y-2 border-b border-slate-800 pb-5">
            <h2 className="text-xl font-bold text-white">Contact Information</h2>
            <p className="text-sm leading-relaxed text-slate-300">
              Connect with our team for exam support, course guidance, or account assistance.
            </p>
          </div>

          <div className="mt-6 space-y-5">
            {CONTACT_INFO_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-primary-300">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                      {item.label}
                    </p>
                    {item.href ? (
                      <a
                        href={item.href}
                        target={item.external ? '_blank' : undefined}
                        rel={item.external ? 'noopener noreferrer' : undefined}
                        className="mt-0.5 block break-all text-sm font-semibold text-white transition-colors hover:text-primary-300"
                      >
                        {item.value}
                      </a>
                    ) : (
                      <p className="mt-0.5 text-sm font-semibold text-white">{item.value}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-8 rounded-xl border border-white/10 bg-white/5 p-4 text-xs text-slate-300">
            <p className="font-semibold text-white">Typical Response Time</p>
            <p className="mt-1 leading-relaxed text-slate-300">
              We usually reply within 24 hours on business days. You can also check quick answers
              in our{' '}
              <Link to="/#faq" className="inline-flex items-center gap-1 font-semibold text-primary-300 hover:underline">
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                FAQ section
              </Link>
              .
            </p>
          </div>
        </aside>

        {/* Right Column: Contact Form */}
        <Card className="p-6 sm:p-8 lg:col-span-3">
          {submittedData ? (
            <div className="space-y-4 py-10 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-success" />
              <h2 className="text-xl font-bold text-slate-900">
                {submittedData.emailed ? 'Message Sent Successfully' : 'Inquiry Ready'}
              </h2>
              <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-600">
                {submittedData.emailed
                  ? `Thank you for reaching out! Your message has been delivered to ${SUPPORT_EMAIL}.`
                  : `Your message is addressed to ${SUPPORT_EMAIL}. If your email app did not open automatically, use the button below.`}
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                {!submittedData.emailed && (
                  <a href={buildMailtoHref(submittedData)}>
                    <Button type="button">
                      <Mail className="h-4 w-4" />
                      Open in Email App
                    </Button>
                  </a>
                )}
                <Button variant="secondary" onClick={() => setSubmittedData(null)}>
                  Send Another Message
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              <div className="border-b border-slate-100 pb-4">
                <h2 className="text-lg font-bold text-slate-900">Send Us a Message</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Fill out the form below and our team will respond to your email.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Full Name"
                  placeholder="Enter your name"
                  required
                  {...register('name')}
                  error={errors.name?.message}
                />
                <Input
                  label="Email Address"
                  type="email"
                  placeholder="you@example.com"
                  required
                  {...register('email')}
                  error={errors.email?.message}
                />
              </div>

              <Input
                label="Subject"
                placeholder="How can we help?"
                required
                {...register('subject')}
                error={errors.subject?.message}
              />

              <div>
                <label
                  htmlFor="contact-message"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Message <span className="text-danger">*</span>
                </label>
                <textarea
                  id="contact-message"
                  rows={5}
                  placeholder="Share details about your question or issue..."
                  {...register('message')}
                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus-ring"
                />
                {errors.message && (
                  <p className="mt-1 text-xs text-danger">{errors.message.message}</p>
                )}
              </div>

              <div className="flex items-center justify-between gap-4 pt-1">
                <p className="text-xs text-slate-500">
                  Direct delivery to <span className="font-medium text-slate-700">{SUPPORT_EMAIL}</span>
                </p>
                <Button type="submit" size="lg" loading={isSubmitting}>
                  <Send className="h-4 w-4" />
                  Send Message
                </Button>
              </div>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}

export function FaqPage() {
  const items = [
    {
      q: 'Why do I need to enroll before starting a test?',
      a: 'Individual test enrollment records your consent to examination instructions, tracks permitted attempt limits, and authorizes server-side question delivery.',
    },
    {
      q: 'What happens if my internet disconnects during an exam?',
      a: 'The exam header immediately indicates unsynchronized offline status. Once reconnected, queued answers sync automatically as long as the server deadline has not expired.',
    },
    {
      q: 'Can administrators edit a test while students are taking it?',
      a: 'Yes, by publishing a new content version. Active attempts remain bound to the original version snapshot so scoring keys never shift mid-exam.',
    },
  ];
  return (
    <div className="container-page max-w-3xl space-y-6 py-12">
      <h1 className="text-3xl font-bold text-slate-900">Frequently Asked Questions</h1>
      <div className="space-y-4">
        {items.map((item) => (
          <Card key={item.q}>
            <h2 className="text-base font-semibold text-slate-900">{item.q}</h2>
            <p className="mt-2 text-sm text-slate-600">{item.a}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

const PRIVACY_SECTIONS = [
  {
    title: 'Information We Collect',
    summary:
      'CertiPro collects only the information needed to authenticate your account, manage enrollments, and deliver personalized exam analytics.',
    bullets: [
      'Account details such as your name, email address, and profile photo provided via Google Sign-In or email registration.',
      'Optional profile fields (e.g., mobile number, college, or organization) when you choose to provide them during onboarding.',
      'Enrollment records, practice/mock test attempts, submitted answers, and score history.',
    ],
  },
  {
    title: 'How We Use Your Data',
    summary: 'Your data is used strictly to operate and improve your learning experience on CertiPro.',
    bullets: [
      'Authenticate your session securely and maintain your student dashboard and progress.',
      'Compute topic-level accuracy, score breakdowns, and historical attempt comparisons.',
      'Send essential account, enrollment, or support communications.',
    ],
  },
  {
    title: 'Examination Integrity & Focus Logs',
    summary:
      'During active examinations, CertiPro records advisory focus and tab-visibility events to protect assessment fairness.',
    bullets: [
      'Visibility and multi-tab checks run only while an exam attempt is in progress.',
      'Integrity logs are reviewed solely for attempt verification and support diagnostics.',
    ],
  },
  {
    title: 'Payments & Third-Party Services',
    summary:
      'CertiPro relies on trusted infrastructure providers and never stores raw payment card details or OAuth passwords.',
    bullets: [
      'Authentication, database storage, and serverless scoring are powered by Google Firebase.',
      'Paid course and subscription checkouts are processed securely through Razorpay.',
    ],
  },
  {
    title: 'Data Security & Retention',
    summary:
      'We apply strict server-side access rules so only you and authorized platform administrators can view your account records.',
    bullets: [
      'OAuth credentials and passwords are never stored in browser local storage.',
      'You may request profile updates or account assistance anytime via our support team.',
    ],
  },
];

const TERMS_SECTIONS = [
  {
    title: 'Account & Enrollment Eligibility',
    summary:
      'By creating an account and enrolling in courses or tests on CertiPro, you agree to provide accurate registration details and maintain account security.',
    bullets: [
      'Individual test enrollment records your agreement to the stated exam instructions and rules.',
      'Accounts are personal and must not be shared across multiple individuals.',
    ],
  },
  {
    title: 'Examination Rules & Attempt Limits',
    summary:
      'Each practice test and mock examination defines its own attempt limits, passing percentage, and timing rules.',
    bullets: [
      'Active attempts remain pinned to the exact test version started so keys never shift mid-exam.',
      'Respect the maximum active attempt limits and permitted resume settings configured for each test.',
    ],
  },
  {
    title: 'Server-Authoritative Scoring & Timers',
    summary:
      'All timers, answer evaluations, negative marking deductions, and pass/fail outcomes are authoritative on the server.',
    bullets: [
      'Offline answers are queued locally and synced upon reconnection, provided the server deadline has not expired.',
      'Attempting to access unreleased answer keys or manipulate client timers may result in account or enrollment suspension.',
    ],
  },
  {
    title: 'Subscriptions, Pricing & Access',
    summary:
      'Paid enrollments and subscription plans grant access to the specified certification modules and mock tests for the stated duration.',
    bullets: [
      'All applicable fees are displayed clearly before Razorpay checkout confirmation.',
      'Access is activated automatically once payment verification completes on the server.',
    ],
  },
  {
    title: 'Acceptable Use & Intellectual Property',
    summary:
      'All examination questions, explanations, diagrams, and platform content remain the intellectual property of CertiPro and its content contributors.',
    bullets: [
      'You may not scrape, redistribute, resell, or publicly repost exam questions or answer keys.',
      'Automated bots, unauthorized API access, or reverse-engineering of scoring endpoints is prohibited.',
    ],
  },
];

function LegalSectionBlock({ id, icon: Icon, badge, title, subtitle, sections }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-5">
      <div className="flex items-start gap-3 border-b border-slate-200 pb-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary-600">{badge}</p>
          <h2 className="text-2xl font-bold text-slate-900">{title}</h2>
          <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
        </div>
      </div>

      <div className="space-y-4">
        {sections.map((section, idx) => (
          <Card key={section.title} className="space-y-2.5">
            <h3 className="text-base font-semibold text-slate-900">
              {idx + 1}. {section.title}
            </h3>
            <p className="text-sm leading-relaxed text-slate-700">{section.summary}</p>
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-600">
              {section.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </section>
  );
}

export function LegalPage() {
  const location = useLocation();

  useEffect(() => {
    const targetId = location.hash ? location.hash.slice(1) : '';
    if (targetId === 'privacy' || targetId === 'terms') {
      requestAnimationFrame(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [location.hash, location.key]);

  const scrollToSection = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="container-page max-w-4xl space-y-10 py-12">
      <div className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-card sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700">
            Last Updated: December 2026
          </span>
          <Link
            to="/certificates"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-primary-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Certificates
          </Link>
        </div>

        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
            Privacy Policy &amp; Terms of Service
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Everything you need to know about how CertiPro handles your personal data and the rules
            governing course enrollments and examinations.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <a
            href="#privacy"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('privacy');
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700 focus-ring"
          >
            <ShieldCheck className="h-4 w-4 text-primary-600" aria-hidden="true" />
            Privacy Policy
          </a>
          <a
            href="#terms"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('terms');
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700 focus-ring"
          >
            <FileText className="h-4 w-4 text-primary-600" aria-hidden="true" />
            Terms &amp; Conditions
          </a>
        </div>
      </div>

      <LegalSectionBlock
        id="privacy"
        icon={ShieldCheck}
        badge="Section 1"
        title="Privacy Policy"
        subtitle="How CertiPro collects, secures, and uses your account and examination information."
        sections={PRIVACY_SECTIONS}
      />

      <LegalSectionBlock
        id="terms"
        icon={FileText}
        badge="Section 2"
        title="Terms & Conditions"
        subtitle="Rules and expectations for using CertiPro, attending exams, and managing enrollments."
        sections={TERMS_SECTIONS}
      />

      <Card className="flex flex-col items-start justify-between gap-4 bg-slate-50/80 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Questions about our policies?</h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Reach us at{' '}
            <a href="mailto:abhilashbadiger0000@gmail.com" className="font-medium text-primary-600 hover:underline">
              abhilashbadiger0000@gmail.com
            </a>{' '}
            or submit an inquiry through our contact form.
          </p>
        </div>
        <Link to="/contact">
          <Button variant="secondary" size="sm">
            Contact Support
          </Button>
        </Link>
      </Card>
    </div>
  );
}
