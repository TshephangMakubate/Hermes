import { useEffect, useState } from "react";
import bgImage from "../../imports/pexels-jplenio-1103970.jpg";

export function ParallaxBackground() {
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const onScroll = () => setOffset(window.scrollY);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
      <div
        className="absolute left-0 right-0 bg-cover bg-center"
        style={{
          backgroundImage: `url(${bgImage})`,
          top: "-20%",
          height: "160%",
          transform: `translate3d(0, ${-offset * 0.3}px, 0)`,
          willChange: "transform",
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#1e293b]/55 via-[#1e293b]/45 to-[#0f172a]/65" />
      <div className="absolute top-[-15%] left-1/2 -translate-x-1/2 w-[900px] h-[500px] bg-[#0EA5E9]/15 rounded-full blur-[160px]" />
    </div>
  );
}
