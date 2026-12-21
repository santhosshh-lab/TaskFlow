import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, Eye, EyeOff, Loader2, Lock, ShieldCheck, Workflow } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { Logo } from '@/components/Logo';
import { extractErrorMessage } from '@/utils/format';

const loginSchema = z.object({
  email: z.string().email('Enter a valid work email'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  name: z.string().min(2, 'Enter your full name'),
  email: z.string().email('Enter a valid work email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  department: z.string().optional(),
  jobTitle: z.string().optional(),
});

type LoginForm = z.infer<typeof loginSchema>;
type RegisterForm = z.infer<typeof registerSchema>;

export function LoginPage() {
  const { login, register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [showPassword, setShowPassword] = useState(false);

  const loginForm = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const registerForm = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', department: '', jobTitle: '' },
  });

  const onLogin = async (values: LoginForm) => {
    try {
      const user = await login(values.email, values.password);
      toast.success(`Welcome back, ${user.name}`);
      navigate('/dashboard');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to sign in'));
    }
  };

  const onRegister = async (values: RegisterForm) => {
    try {
      const user = await registerAccount(values);
      toast.success(`Account created for ${user.name}`);
      navigate('/dashboard');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Registration failed'));
    }
  };

  return (
    <div className="grid min-h-screen bg-[#09090b] text-zinc-100 lg:grid-cols-2">
      {/* Left Obsidian Brand Panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-zinc-800/80 bg-[#0d0d10] p-12 lg:flex">
        <div className="bg-dev-grid pointer-events-none absolute inset-0 opacity-60" />
        <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-emerald-500/[0.06] blur-3xl" />

        <div className="relative z-10 animate-fade-in">
          <Logo />
        </div>

        <div className="relative z-10 max-w-md space-y-6 animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-subtle-pulse" />
            Workflow & Approval Engine
          </span>

          <h2 className="text-3xl font-semibold leading-tight tracking-tight text-zinc-50">
            Structured workflows.
            <br />
            <span className="text-emerald-400">Auditable approvals.</span>
          </h2>
          <p className="text-sm leading-relaxed text-zinc-400">
            Route requests through configurable multi-stage approvals with snapshot integrity,
            role-based access control, and complete history — built for engineering and operations teams.
          </p>

          <div className="space-y-4 pt-3">
            {[
              {
                icon: Workflow,
                title: 'Configurable Multi-Stage Engine',
                desc: 'Snapshot-protected stages prevent mid-flight workflow edits from breaking active tasks.',
              },
              {
                icon: ShieldCheck,
                title: 'Atomic Concurrency Guards',
                desc: 'Backend-enforced RBAC with conditional updates that eliminate duplicate approvals.',
              },
              {
                icon: CheckCircle2,
                title: 'Immutable Audit Trail & SLAs',
                desc: 'Every task creation, assignment, approval, and rejection is logged in MongoDB.',
              },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3 animate-fade-up"
                  style={{ animationDelay: `${100 + idx * 80}ms` }}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-emerald-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-zinc-100">{item.title}</p>
                    <p className="text-xs text-zinc-500">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 text-xs text-zinc-600">
          © {new Date().getFullYear()} TaskFlow
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex flex-col items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-md animate-fade-up">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>

          <div className="tf-card p-8">
            <div className="mb-6">
              <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
                {mode === 'login' ? 'Sign in to TaskFlow' : 'Request an account'}
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                {mode === 'login'
                  ? 'Enter your workspace credentials to continue.'
                  : 'Available when public registration is enabled by an admin.'}
              </p>
            </div>

            {mode === 'login' ? (
              <form onSubmit={loginForm.handleSubmit(onLogin)} className="space-y-4">
                <div>
                  <label className="tf-label" htmlFor="login-email">
                    Work Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@taskflow.demo"
                    className="tf-input"
                    {...loginForm.register('email')}
                  />
                  {loginForm.formState.errors.email && (
                    <p className="mt-1 text-xs text-red-400">
                      {loginForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="tf-label" htmlFor="login-password">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      className="tf-input pr-10"
                      {...loginForm.register('password')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 transition hover:text-zinc-300"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {loginForm.formState.errors.password && (
                    <p className="mt-1 text-xs text-red-400">
                      {loginForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loginForm.formState.isSubmitting}
                  className="tf-btn-primary w-full py-2.5"
                >
                  {loginForm.formState.isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Lock className="h-4 w-4" />
                  )}
                  Sign in
                </button>
              </form>
            ) : (
              <form onSubmit={registerForm.handleSubmit(onRegister)} className="space-y-4">
                <div>
                  <label className="tf-label" htmlFor="reg-name">
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    placeholder="Alex Morgan"
                    className="tf-input"
                    {...registerForm.register('name')}
                  />
                  {registerForm.formState.errors.name && (
                    <p className="mt-1 text-xs text-red-400">
                      {registerForm.formState.errors.name.message}
                    </p>
                  )}
                </div>
                <div>
                  <label className="tf-label" htmlFor="reg-email">
                    Work Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    placeholder="alex@company.com"
                    className="tf-input"
                    {...registerForm.register('email')}
                  />
                  {registerForm.formState.errors.email && (
                    <p className="mt-1 text-xs text-red-400">
                      {registerForm.formState.errors.email.message}
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="tf-label" htmlFor="reg-dept">
                      Department
                    </label>
                    <input
                      id="reg-dept"
                      type="text"
                      placeholder="Product"
                      className="tf-input"
                      {...registerForm.register('department')}
                    />
                  </div>
                  <div>
                    <label className="tf-label" htmlFor="reg-title">
                      Job Title
                    </label>
                    <input
                      id="reg-title"
                      type="text"
                      placeholder="Analyst"
                      className="tf-input"
                      {...registerForm.register('jobTitle')}
                    />
                  </div>
                </div>
                <div>
                  <label className="tf-label" htmlFor="reg-password">
                    Password
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    placeholder="Minimum 8 characters"
                    className="tf-input"
                    {...registerForm.register('password')}
                  />
                  {registerForm.formState.errors.password && (
                    <p className="mt-1 text-xs text-red-400">
                      {registerForm.formState.errors.password.message}
                    </p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={registerForm.formState.isSubmitting}
                  className="tf-btn-primary w-full py-2.5"
                >
                  {registerForm.formState.isSubmitting && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Create Employee Account
                </button>
              </form>
            )}

            <div className="mt-6 border-t border-zinc-800/80 pt-4 text-center text-xs text-zinc-500">
              {mode === 'login' ? (
                <>
                  Need an employee account?{' '}
                  <button
                    type="button"
                    onClick={() => setMode('register')}
                    className="font-medium text-emerald-400 hover:underline"
                  >
                    Register
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="font-medium text-emerald-400 hover:underline"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-zinc-800/70 bg-[#0d0d10] px-4 py-3 text-xs text-zinc-400">
            <p className="font-medium text-zinc-300">Demo Accounts</p>
            <div className="mt-2 space-y-1 font-mono text-[11px]">
              {[
                { label: 'Admin', email: 'admin@taskflow.demo' },
                { label: 'Reviewer', email: 'reviewer@taskflow.demo' },
                { label: 'Employee', email: 'employee@taskflow.demo' },
              ].map((acc) => (
                <div key={acc.email} className="flex justify-between">
                  <span className="text-zinc-500">{acc.label}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      loginForm.setValue('email', acc.email);
                    }}
                    className="text-emerald-400 transition hover:text-emerald-300 hover:underline"
                  >
                    {acc.email}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
