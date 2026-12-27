"use client";
import { useState } from "react";
import { MotionConfig, motion } from "motion/react";
import { BookOpenText, Dumbbell, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Practice } from "./practice";
import { Revision } from "./revision";

// Ask is hidden for now. To bring it back: import { Ask } from "./ask", add ["ask", "Ask", MessageCircle, Ask] here and use grid-cols-3.
const tabs = [["practice", "Practice", Dumbbell, Practice], ["revision", "Summarize", BookOpenText, Revision]] as const;

/** The Study button and the drawer it opens from the bottom. */
export function Study({ id }: { id: string }) {
  const [tab, setTab] = useState("practice");
  return (
    <Drawer shouldScaleBackground={false}>
      <DrawerTrigger asChild><Button size="sm" className="mr-1 shrink-0"><GraduationCap size={16} />Study</Button></DrawerTrigger>
      <DrawerContent className="h-[88dvh] overflow-hidden rounded-t-3xl outline-none">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-brand/10 to-transparent" aria-hidden />
        <MotionConfig reducedMotion="user">
          <div className="relative mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col gap-4 px-4 pb-4">
            <DrawerHeader className="flex items-center gap-3 px-0 pb-0 text-left">
              <motion.span initial={{ rotate: -12, scale: 0.8 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 14 }} className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground"><GraduationCap size={22} /></motion.span>
              <div>
                <DrawerTitle className="font-display text-2xl">Study</DrawerTitle>
                <DrawerDescription>Test yourself on this page.</DrawerDescription>
              </div>
            </DrawerHeader>
            <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
              <TabsList className="grid h-auto grid-cols-2 rounded-full border bg-card p-1">{tabs.map(([v, label, Icon]) => <TabsTrigger key={v} value={v} className="gap-2 rounded-full py-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Icon size={16} />{label}</TabsTrigger>)}</TabsList>
              {/* Practice stays mounted so switching tabs keeps it; Summarize reloads to show what is due now */}
              {tabs.map(([v, , , View]) => <TabsContent key={v} value={v} forceMount={v === "revision" ? undefined : true} className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1 data-[state=inactive]:hidden"><View id={id} /></TabsContent>)}
            </Tabs>
          </div>
        </MotionConfig>
      </DrawerContent>
    </Drawer>
  );
}
