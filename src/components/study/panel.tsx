"use client";
import { useState } from "react";
import { MotionConfig } from "motion/react";
import { BookOpenText, Dumbbell, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { Practice } from "./practice";
import { Revision } from "./revision";

// Ask is hidden for now. To bring it back: import { Ask } from "./ask", add ["ask", "Ask", MessageCircle, Ask] here and use grid-cols-3.
const tabs = [["practice", "Practice", Dumbbell, Practice], ["revision", "Summarize", BookOpenText, Revision]] as const;

/** The Study button and the drawer it opens from the bottom. */
export function Study({ id }: { id: string }) {
  const [tab, setTab] = useState("practice");
  return (
    <Drawer shouldScaleBackground={false}>
      <DrawerTrigger asChild><Button size="sm" variant="outline" className="shrink-0 rounded-full"><GraduationCap size={16} />Study</Button></DrawerTrigger>
      <DrawerContent className="h-[92dvh] overflow-hidden rounded-t-3xl outline-none">
        <MotionConfig reducedMotion="user">
          <Tabs value={tab} onValueChange={setTab} className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col px-4 pb-4 md:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b py-3">
              <DrawerHeader className="flex items-center gap-3 p-0 text-left">
                <GraduationCap size={22} className="shrink-0 text-muted-foreground" />
                <div>
                  <DrawerTitle className="font-display text-xl">Study</DrawerTitle>
                  <DrawerDescription>{tab === "practice" ? "Test yourself on this page." : "Revise this page quickly."}</DrawerDescription>
                </div>
              </DrawerHeader>
              <TabsList className="h-auto gap-0.5 rounded-lg bg-muted p-0.5">{tabs.map(([v, label, Icon]) => <TabsTrigger key={v} value={v} className="gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium hover:text-foreground data-[state=active]:bg-foreground/10 data-[state=active]:text-foreground data-[state=active]:shadow-none"><Icon size={14} />{label}</TabsTrigger>)}</TabsList>
            </div>
            {/* Practice stays mounted so switching tabs keeps it; Summarize reloads to show what is due now */}
            {tabs.map(([v, , , View]) => <TabsContent key={v} value={v} forceMount={v === "revision" ? undefined : true} className={cn("mt-4 min-h-0 flex-1 overflow-y-auto data-[state=inactive]:hidden", v === "practice" && "md:overflow-hidden")}><View id={id} /></TabsContent>)}
          </Tabs>
        </MotionConfig>
      </DrawerContent>
    </Drawer>
  );
}
