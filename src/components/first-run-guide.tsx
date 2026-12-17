"use client";

import { useState } from "react";
import { authenticatedFetch } from "@/lib/auth-client";
import { Dialog, Button, Stepper } from "@/components/ui";

export function FirstRunGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step,setStep]=useState(0);
  const [chosen,setChosen]=useState("");
  const screens=[
    {title:"How ClozeForge works",text:"Add study material, check the source, generate cards, then review every draft before export."},
    {title:"Safety rules",text:"Remove patient identifiers. Local-guideline claims are flagged. Every card remains a draft until you accept it."},
    {title:"Create your first deck",text:"Choose a deck for your next study session."},
  ];
  const finish=async()=>{try{const response=await authenticatedFetch("/api/settings");if(response.ok){const settings=await response.json();await authenticatedFetch("/api/settings",{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({...settings,onboardingComplete:true})})}}catch{}onClose();};
  return <Dialog open={open} title={screens[step].title} onClose={onClose} actions={<><Button variant="secondary" onClick={onClose}>Skip</Button>{step>0&&<Button variant="secondary" onClick={()=>setStep(step-1)}>Back</Button>}{step<2?<Button onClick={()=>setStep(step+1)}>Next</Button>:<Button onClick={()=>void finish()} disabled={!chosen}>Finish</Button>}</>}><Stepper steps={["How it works","Safety","First deck"]} value={step}/><p>{screens[step].text}</p>{step===2&&<div style={{display:"grid",gap:"8px"}}>{["MDCG::Medicine","MDCG::Surgery","MDCG::Paediatrics"].map((name)=><Button variant={chosen===name?"primary":"secondary"} key={name} onClick={()=>setChosen(name)}>{name}</Button>)}</div>}</Dialog>;
}
