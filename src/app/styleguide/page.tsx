import { notFound } from "next/navigation";
import { Button, IconButton, Input, Textarea, Select, Tabs, Chip, Badge, Card, Stat, DeckTile, Stepper, ProgressBar, EmptyState, Skeleton, ErrorState, Logo } from "@/components/ui";

export default function StyleguidePage() {
  if (process.env.ENABLE_STYLEGUIDE !== "true") notFound();
  return <main style={{ minHeight:"100dvh", padding:"24px", background:"var(--cf-bg)", color:"var(--cf-ink)" }}><header><Logo /><h1>Component styleguide</h1></header><div className="page-grid two">
    <Card><h2>Buttons</h2><div style={{display:"flex",gap:"8px",flexWrap:"wrap"}}><Button>Primary</Button><Button variant="secondary">Secondary</Button><Button variant="ghost">Ghost</Button><Button variant="danger">Danger</Button><IconButton label="Example">+</IconButton></div></Card>
    <Card><h2>Fields</h2><Input aria-label="Example input" placeholder="Input"/><Textarea aria-label="Example textarea" placeholder="Textarea"/><Select aria-label="Example select" defaultValue="One"><option>One</option><option>Two</option></Select></Card>
    <Card><h2>Tabs and chips</h2><Tabs items={[{id:"one",label:"One"},{id:"two",label:"Two"}]} value="one" onChange={()=>{}}/><div style={{display:"flex",gap:"8px",marginTop:"12px"}}><Chip active>Neutral</Chip><Chip tone="success">Success</Chip><Chip tone="warning">Warning</Chip><Chip tone="danger">Danger</Chip><Badge tone="success">Badge</Badge></div></Card>
    <Card><h2>Stats and deck</h2><Stat label="Drafts" value={12}/><DeckTile name="MDCG::Medicine" description="Internal medicine" drafts={12} accepted={4} href="#" /></Card>
    <Card><h2>Progress and stepper</h2><Stepper steps={["Add","Check","Review","Export"]} value={2}/><ProgressBar value={65} label="Example progress"/></Card>
    <Card><h2>States</h2><Skeleton rows={2}/><EmptyState title="Nothing here"/><ErrorState description="Example error"/></Card>
  </div></main>;
}
