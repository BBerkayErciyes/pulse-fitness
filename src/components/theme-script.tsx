export const THEME_KEY = "pulse-theme";

// Runs before the first paint, so a dark page never flashes white. Without a
// stored choice the system setting decides.
const script = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;var c=document.documentElement;c.classList.toggle("dark",d);c.style.colorScheme=d?"dark":"light"}catch(e){}})()`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
