import {ChevronDown,Users} from 'lucide-react';

export function RegisteredMembersList({members}:{members:{id:number;name:string}[]}) {
  const sorted=[...members].sort((a,b)=>a.name.localeCompare(b.name,'da'));
  return <details className="signup-members">
    <summary><Users aria-hidden="true"/><strong>Se tilmeldte ({sorted.length})</strong><ChevronDown aria-hidden="true"/></summary>
    {sorted.length?<ul>{sorted.map(member=><li key={member.id}>{member.name}</li>)}</ul>:<p>Ingen medlemmer er tilmeldt endnu.</p>}
  </details>;
}
