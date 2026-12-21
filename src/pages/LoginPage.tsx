import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, Check, Eye, EyeOff, Loader2 } from 'lucide-react';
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
      toast.success(`Signed in as ${user.name}`);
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
    <div className="grid min-h-screen bg-white text-zinc-900 lg:grid-cols-[1.05fr_1fr]">
      {/* Left Minimal Product Showcase Panel */}
      <div className="hidden flex-col justify-between border-r border-zinc-200 bg-[#f7f7f8] p-10 lg:flex xl:p-14">
        <Logo />

        <div className="max-w-md space-y-6">
          <div>
            <h2 className="text-[26px] font-semibold leading-[1.2] tracking-[-0.025em] text-zinc-900">
              Workflows and approvals, organized in one place.
            </h2>
            <p className="mt-3 text-[14px] leading-relaxed text-zinc-600">
              Route operational requests through sequential approval stages with clear
              ownership, SLA tracking, and a complete audit record.
            </p>
          </div>

          {/* Static structural preview card — restrained Pipefy/Linear feel */}
          <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-zinc-400">PROC-204</span>
                <span className="text-[13px] font-medium text-zinc-900">
                  Vendor Contract Renewal
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                In review
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                { label: 'Manager', state: 'done', sub: 'Approved' },
                { label: 'Finance', state: 'active', sub: '24h SLA' },
                { label: 'Operations', state: 'wait', sub: 'Waiting' },
              ].map((step) => (
                <div
                  key={step.label}
                  className={
                    step.state === 'done'
                      ? 'rounded border border-emerald-200 bg-emerald-50/50 p-2'
                      : step.state === 'active'
                        ? 'rounded border border-blue-200 bg-blue-50/50 p-2'
                        : 'rounded border border-zinc-200 bg-zinc-50 p-2'
                  }
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-zinc-800">{step.label}</span>
                    {step.state === 'done' && (
                      <Check className="h-3 w-3 text-emerald-600" />
                    )}
                  </div>
                  <p className="mt-0.5 text-[10px] text-zinc-500">{step.sub}</p>
                </div>
              ))}
            </div>
          </div>

          <ul className="space-y-2 text-[13px] text-zinc-600">
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-zinc-400" />
              Snapshot-locked stages prevent mid-flight workflow drift
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-zinc-400" />
              Role-based access enforced strictly at the API layer
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-zinc-400" />
              Atomic updates prevent duplicate concurrent approvals
            </li>
          </ul>
        </div>

        <p className="text-[12px] text-zinc-400">
          © {new Date().getFullYear()} TaskFlow
        </p>
      </div>

      {/* Right Authentication Form */}
      <div className="flex flex-col items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-[360px]">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>

          <div className="mb-6">
            <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-zinc-900">
              {mode === 'login' ? 'Sign in to your account' : 'Create employee account'}
            </h1>
            <p className="mt-1 text-[13px] text-zinc-500">
              {mode === 'login'
                ? 'Enter your work email and password to continue.'
                : 'Self-registration is available when enabled by an administrator.'}
            </p>
          </div>

          {mode === 'login' ? (
            <form onSubmit={loginForm.handleSubmit(onLogin)} className="space-y-3.5">
              <div>
                <label className="tf-label" htmlFor="login-email">
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@company.com"
                  className="tf-input py-2"
                  {...loginForm.register('email')}
                />
                {loginForm.formState.errors.email && (
                  <p className="mt-1 text-[12px] text-red-600">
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
                    placeholder="Enter password"
                    className="tf-input py-2 pr-9"
                    {...loginForm.register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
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
                  <p className="mt-1 text-[12px] text-red-600">
                    {loginForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loginForm.formState.isSubmitting}
                className="tf-btn-primary w-full py-2 mt-1"
              >
                {loginForm.formState.isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    Continue
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={registerForm.handleSubmit(onRegister)} className="space-y-3">
              <div>
                <label className="tf-label" htmlFor="reg-name">
                  Full name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  placeholder="Alex Morgan"
                  className="tf-input py-2"
                  {...registerForm.register('name')}
                />
                {registerForm.formState.errors.name && (
                  <p className="mt-1 text-[12px] text-red-600">
                    {registerForm.formState.errors.name.message}
                  </p>
                )}
              </div>
              <div>
                <label className="tf-label" htmlFor="reg-email">
                  Email address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  placeholder="alex@company.com"
                  className="tf-input py-2"
                  {...registerForm.register('email')}
                />
                {registerForm.formState.errors.email && (
                  <p className="mt-1 text-[12px] text-red-600">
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
                    className="tf-input py-2"
                    {...registerForm.register('department')}
                  />
                </div>
                <div>
                  <label className="tf-label" htmlFor="reg-title">
                    Job title
                  </label>
                  <input
                    id="reg-title"
                    type="text"
                    placeholder="Analyst"
                    className="tf-input py-2"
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
                  className="tf-input py-2"
                  {...registerForm.register('password')}
                />
                {registerForm.formState.errors.password && (
                  <p className="mt-1 text-[12px] text-red-600">
                    {registerForm.formState.errors.password.message}
                  </p>
                )}
              </div>
              <button
                type="submit"
                disabled={registerForm.formState.isSubmitting}
                className="tf-btn-primary w-full py-2 mt-1"
              >
                {registerForm.formState.isSubmitting && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Create account
              </button>
            </form>
          )}

          <p className="mt-5 text-center text-[12px] text-zinc-500">
            {mode === 'login' ? (
              <>
                Need an employee account?{' '}
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className="font-medium text-zinc-900 underline decoration-zinc-300 underline-offset-2 hover:decoration-zinc-900"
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
                  className="font-medium text-zinc-900 underline decoration-zinc-300 underline-offset-2 hover:decoration-zinc-900"
                >
                  Sign in
                </button>
              </>
            )}
          </p>

          {/* Compact demo quick-fill (emails only, never hardcoded passwords) */}
          <div className="mt-8 rounded-md border border-zinc-200 bg-zinc-50/70 p-3">
            <p className="text-[11px] font-medium text-zinc-500">
              Demo accounts (click email to fill)
            </p>
            <div className="mt-2 divide-y divide-zinc-200/70 text-[12px]">
              {[
                { role: 'Admin', email: 'admin@taskflow.demo' },
                { role: 'Reviewer', email: 'reviewer@taskflow.demo' },
                { role: 'Employee', email: 'employee@taskflow.demo' },
              ].map((acc) => (
                <div
                  key={acc.email}
                  className="flex items-center justify-between py-1.5"
                >
                  <span className="text-zinc-500">{acc.role}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      loginForm.setValue('email', acc.email);
                    }}
                    className="font-mono text-[11px] text-zinc-800 hover:text-blue-600 hover:underline"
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
