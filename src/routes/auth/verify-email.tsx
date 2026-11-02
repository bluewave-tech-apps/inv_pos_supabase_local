import { createFileRoute, Link } from '@tanstack/react-router'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { MailCheck, CheckCircle2, ArrowRight } from 'lucide-react'

export const Route = createFileRoute('/auth/verify-email')({
  component: VerifyEmailPage,
})

function VerifyEmailPage() {
  return (
    <div className="flex min-h-[75vh] items-center justify-center p-4">
      <Card className="w-full max-w-md border-[#222d42] bg-[#111622] text-slate-100 shadow-2xl">
        <CardHeader className="space-y-1.5 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              <MailCheck className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg font-bold text-white tracking-tight">
                Email Verification
              </CardTitle>
            </div>
          </div>
          <CardDescription className="text-xs text-slate-400">
            Confirm your registered enterprise email address.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-3 rounded-lg border border-emerald-500/30 bg-emerald-950/40 p-4 text-xs text-emerald-300">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-emerald-200">Email Verification Confirmed</p>
              <p className="text-slate-300 leading-relaxed">
                Your email address has been verified with Supabase Auth. If your employee profile
                is active, you can sign in to the operations terminal.
              </p>
            </div>
          </div>

          <Link to="/auth/login" className="block w-full">
            <Button className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold">
              Continue to Sign In
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  )
}

