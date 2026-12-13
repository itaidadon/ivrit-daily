/** Launch screen while the app decides which screen to open; matches the static splash in index.html. */
export default function Splash() {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-3.5 bg-cream" aria-busy="true" data-testid="splash">
      <img src="/favicon.svg" width={72} height={72} alt="" className="rounded-[18px]" />
      <div className="text-[22px] font-extrabold text-ink">Ivrit Daily</div>
    </div>
  )
}
