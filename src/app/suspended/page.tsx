export default function Page() {
  return <div className="grid min-h-screen place-items-center p-6 text-center"><div><h1 className="text-xl font-semibold">Account suspended</h1><p className="mt-2 text-sm text-ink-3">Please contact support if you believe this is a mistake.</p><form action="/auth/signout" method="post"><button className="mt-6 text-sm text-primary">Sign out</button></form></div></div>;
}
