import { useOutletContext } from "react-router-dom";
import { Card, EmptyState, PageHeading } from "./UI";
import { Icon } from "./Icon";
export function Dashboard(){
  const org=useOutletContext();
  return <><PageHeading label="Organizer workspace" title="Dashboard">Your organization and events, in one place.</PageHeading>
    <section className="org-banner relative isolate flex items-center gap-4 overflow-hidden rounded-xl bg-[#104f4b] p-5 text-white sm:p-7">
      <svg aria-hidden="true" viewBox="0 0 290 160" className="absolute inset-y-0 right-0 -z-10 h-full w-auto opacity-30" fill="none" stroke="#82cab7">{[0,1,2,3,4,5,6].map(i=><path key={i} d={`M${110+i*23} -30 L${44+i*23} 90 Q${26+i*23} 126 ${65+i*23} 126 H310`}/>)}</svg>
      <img className="h-14 w-14 shrink-0 rounded-xl border border-white/20 bg-white object-contain sm:h-16 sm:w-16" src={`/api/organizations/${org.id}/logo`} alt={org.name+" logo"}/>
      <div className="min-w-0"><p className="eyebrow text-teal-100">Organization</p><h2 className="mt-1 break-words text-xl font-semibold sm:text-2xl">{org.name}</h2></div>
    </section>
    <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1.45fr_1fr]">
      <Card><div className="card-head"><span className="icon-box"><Icon name="calendar"/></span><h2>Event activity</h2></div><EmptyState/></Card>
      <Card><div className="card-head"><span className="icon-box"><Icon name="building"/></span><h2>Organization profile</h2></div>
        <div className="space-y-4 p-5 text-sm"><p className="whitespace-pre-line break-words leading-6 text-muted">{org.description}</p>
        <dl className="grid gap-3 border-t border-border pt-4">{[["mail","Email",org.email],["phone","Phone",org.phone]].map(([icon,label,value])=><div key={label} className="flex items-start gap-3"><Icon name={icon} className="mt-1 shrink-0 text-muted"/><div className="min-w-0"><dt className="text-xs text-muted">{label}</dt><dd className="break-words font-medium">{value}</dd></div></div>)}</dl></div>
      </Card></div></>;
}
