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
    <div className="grid min-h-screen lg:grid-cols-2 bg-slate-50">
      {/* Left Enterprise Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-navy-950 p-12 text-white relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
        <div className="relative z-10">
          <Logo variant="light" />
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <h2 className="text-3xl font-semibold tracking-tight leading-tight">
            Structured workflows.
            <br />
            Auditable approvals.
          </h2>
          <p className="text-sm leading-relaxed text-navy-200">
            TaskFlow helps operations, engineering, and finance teams route requests through
            configurable multi-stage approvals with complete accountability and zero bottlenecks.
          </p>

          <div className="space-y-4 pt-4">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-800 text-blue-300">
                <Workflow className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-white">Configurable Multi-Stage Engine</p>
                <p className="text-xs text-navy-300">
                  Snapshot-protected stages prevent mid-flight workflow edits from breaking active tasks.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-800 text-blue-300">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-white">Role-Based Access & Atomic Guards</p>
                <p className="text-xs text-navy-300">
                  Backend-enforced RBAC with conditional updates to eliminate duplicate approvals.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-800 text-blue-300">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-white">Full Audit History & Deadlines</p>
                <p className="text-xs text-navy-300">
                  Every creation, assignment, approval, and rejection is logged in MongoDB.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-navy-400">
          © {new Date().getFullYear()} TaskFlow Enterprise Workflow Management
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex flex-col items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Logo variant="dark" />
          </div>

          <div className="tf-card p-8">
            <div className="mb-6">
              <h1 className="text-xl font-semibold text-navy-900">
                {mode === 'login' ? 'Sign in to TaskFlow' : 'Request an account'}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                {mode === 'login'
                  ? 'Enter your organization credentials to continue.'
                  : 'Available when public registration is enabled by your administrator.'}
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
                    <p className="mt-1 text-xs text-red-600">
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
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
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
                    <p className="mt-1 text-xs text-red-600">
                      {loginForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loginForm.formState.isSubmitting}
                  className="tf-btn-navy w-full py-2.5"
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
                    <p className="mt-1 text-xs text-red-600">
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
                    <p className="mt-1 text-xs text-red-600">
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
                    <p className="mt-1 text-xs text-red-600">
                      {registerForm.formState.errors.password.message}
                    </p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={registerForm.formState.isSubmitting}
                  className="tf-btn-navy w-full py-2.5"
                >
                  {registerForm.formState.isSubmitting && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Create Employee Account
                </button>
              </form>
            )}

            <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
              {mode === 'login' ? (
                <>
                  Need an employee account?{' '}
                  <button
                    type="button"
                    onClick={() => setMode('register')}
                    className="font-medium text-brand-600 hover:underline"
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
                    className="font-medium text-brand-600 hover:underline"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
            <p className="font-semibold text-navy-900">Seeded Demo Accounts</p>
            <div className="mt-2 space-y-1 font-mono text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Admin</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    loginForm.setValue('email', 'admin@taskflow.demo');
                  }}
                  className="text-brand-600 hover:underline"
                >
                  admin@taskflow.demo
                </button>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Reviewer</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    loginForm.setValue('email', 'reviewer@taskflow.demo');
                  }}
                  className="text-brand-600 hover:underline"
                >
                  reviewer@taskflow.demo
                </button>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Employee</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    loginForm.setValue('email', 'employee@taskflow.demo');
                  }}
                  className="text-brand-600 hover:underline"
                >
                  employee@taskflow.demo
                </button>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              Click any email to pre-fill. Password is documented in the project README (never hardcoded in the client bundle).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
