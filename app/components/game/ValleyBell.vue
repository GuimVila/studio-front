<template>
  <dialog ref="panel" aria-labelledby="bell-title" @close="emit('close')" @click.self="panel?.close()">
    <article>
      <header><span>La Bruna · Masia de la vall</span><button aria-label="Tanca" @click="panel?.close()">×</button></header>
      <template v-if="!valley.repaired">
        <h2 id="bell-title">La campana muda</h2>
        <p>«El llamp ha fet caure el campanar. He tornat a connectar els dos senyals, però un ha quedat invertit. Quan arriben junts, s’anul·len. Em dones un cop de mà?»</p>
        <svg viewBox="0 0 480 126" role="img" aria-label="Dues ones oposades a dalt, la suma a baix">
          <path stroke="#37544c" d="M0 33H480 M0 96H480" />
          <path :d="trace(0)" stroke="#ffdb9c" />
          <path :d="trace(1)" stroke="#e78b6e" stroke-dasharray="4 3" />
          <path :d="trace(2)" stroke="#93d4b8" />
        </svg>
        <p class="note" aria-live="polite">{{ delay ? "Ara se sent una part del so. El retard desplaça l’ona. Prova de canviar-ne el signe." : "La suma és la línia verda. Ara mateix, silenci." }}</p>
        <div class="choices">
          <button @click="tryDelay">{{ delay ? "Treure el retard" : "Retardar 1 ms" }}</button>
          <button class="gold" @click="repair">Invertir la polaritat</button>
        </div>
      </template>
      <template v-else-if="!valley.lantern">
        <h2 id="bell-title">Ja se sent des del tren!</h2>
        <svg viewBox="0 0 480 66" role="img" aria-label="Les dues còpies coincideixen i es reforcen">
          <path :d="trace(0)" stroke="#93d4b8" />
        </svg>
        <p>Les dues còpies tornen a sumar-se. Has canviat el signe del segon senyal sense moure’l en el temps.</p>
        <p>«T’he portat un fanal i material per començar el poblat. On vols que l’encengui?»</p>
        <div class="choices">
          <button @click="choose('door')">A la porta<small>+ material per a una foguera</small></button>
          <button @click="choose('trail')">Al camí<small>+ material per a un refugi</small></button>
        </div>
      </template>
      <template v-else>
        <h2 id="bell-title">{{ valley.festival ? "Festa a la vall" : "El teu poblat" }}</h2>
        <p v-if="stage===4">«He penjat les cintes de les teves excursions a la plaça. Cada descoberta hi deixa un color. Quan tornis del camí, trobaràs llenya a cobert si hi construeixes un llenyer.»</p>
        <p v-else-if="stage===3">«Ja tenim una història per explicar. Ens falta un lloc on fer rotllana. On vols encendre el primer foc?»</p>
        <p v-else-if="stage===2">«Quan era petita, comptàvem els salts de les pedres al riu. Porta’m un rècord o una captura i ho celebrarem.»</p>
        <p v-else-if="stage===1">«La campana ha despertat la vall. La gent dels camins ens ha deixat objectes escampats. Torna amb una troballa i el record d’una excursió.»</p>
        <p v-else-if="valley.festival">«Mira els banderins! Des que tenim un lloc per trobar-nos, la vall torna a fer festa.»</p>
        <p v-else-if="!gathering">«A la motxilla hi tens material. Fes una foguera o un refugi on ens puguem trobar. Quan tornis del riu o d’una cursa, farem festa!»</p>
        <p v-else>«Ja tenim lloc per a la festa. Porta’ns una història del riu o de les curses! Prova de fer saltirons, pescar, saltar a l’aigua o acabar una cursa.»</p>
        <div class="choices">
          <button @click="emit('ring'); panel?.close()">Toca la campana</button>
          <button class="gold" @click="emit('build')">Construeix</button>
        </div>
      </template>
      <details>
        <summary>Quadern de la vall · {{stage}} / 4</summary>
        <p class="note">Al bosc, talla el pas a l’esquirol. Per dur les cabres al tancat, acosta-t’hi per darrere. De nit, surt amb una torxa encesa.</p>
        <p class="note">A la baixada, encadena rebots i portes. Al riu, prem salt dues vegades per fer un gir i aterra dret. A les curses amb muntura, salta les barres de fusta.</p>
        <dl><div v-for="row in strides" :key="row[0]"><dt>{{row[0]}}</dt><dd>{{row[1]}}</dd></div></dl>
        <button :aria-pressed="ghost" @click="emit('toggleGhost')">{{ghost?'Amaga':'Mostra'}} el fantasma del rècord</button>
      </details>
      <footer>
        <NuxtLink v-if="article" :to="article" @click="emit('save')">Per què passa? · Llegeix l’article</NuxtLink>
        <button v-if="!valley.lantern" @click="emit('defer')">Ara no</button>
      </footer>
    </article>
  </dialog>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { bellMix, signal, type Lantern, type Valley } from "~/lib/game/valley";

defineProps<{ stage:number; strides:string[][];ghost:boolean;valley: Valley; gathering: boolean; article: string }>();
const emit = defineEmits<{
  toggleGhost: []; close: []; repair: []; ring: []; delay: []; choose: [spot: Lantern]; defer: []; build: []; save: [];
}>();
const panel = ref<HTMLDialogElement>();
const delay = ref(false);
function trace(row: number) {
  return Array.from({ length: 481 }, (_, i) => {
    const t = i / 32000;
    const value = row === 0 ? signal(t) : row === 1 ? -signal(t - (delay.value ? 0.001 : 0)) : bellMix(t, false, delay.value);
    return (i ? "L" : "M") + i + " " + ((row === 2 ? 96 : 33) - 25 * value).toFixed(2);
  }).join("");
}
function tryDelay() { delay.value = !delay.value; if (delay.value) emit("delay"); }
function repair() { delay.value = false; emit("repair"); }
function choose(spot: Lantern) { emit("choose", spot); }
onMounted(() => panel.value?.showModal());
</script>

<style scoped>
dialog { margin: auto; padding: 0; width: min(29rem, calc(100vw - 1.5rem)); max-height: 92dvh; overflow: auto; color: var(--text); background: linear-gradient(155deg,#1d3832,#0e1e1b); border: 1px solid #827253; border-radius: 1.2rem; }
dialog::backdrop { background: rgb(8 15 13 / .54); backdrop-filter: blur(4px); }
article { padding: clamp(1.05rem,3vw,1.6rem); }
header, footer, .choices { display: flex; align-items: center; justify-content: space-between; gap: .55rem; }
header span { font-size: .73rem; font-weight: 700; color: var(--accent); text-transform: uppercase; letter-spacing: .12em; }
h2 { font: 550 clamp(1.7rem,4vw,2.1rem)/1.1 'Source Serif 4 Variable',Georgia,serif; color: #fff5df; margin: .5rem 0; }
p { line-height: 1.5; margin: 1rem 0; }
.note, footer { font-size: .86rem; color: #d3d9ce; }
svg { width: 100%; background: #0c211e; border-radius: .6rem; padding: .5rem; fill: none; stroke-width: 2; }
button { font: inherit; color: inherit; cursor: pointer; min-height: 44px; min-width: 44px; border-radius: .7rem; }
header button { font-size: 1.6rem; background: var(--slot); }
.choices { align-items: stretch; }
.choices button { flex: 1; background: var(--slot); border: 1px solid var(--edge); padding: .75rem; font-size: .92rem; font-weight: 700; }
.choices .gold { background: var(--accent); color: var(--accent-text); }
button:hover { border-color: var(--accent); filter: brightness(1.12); }
small { display: block; font-size: .78rem; font-weight: 400; margin-top: .3rem; }
footer { margin-top: 1rem; }
footer button { margin-left: auto; }
a { color: #f9d79c; text-decoration: underline; text-underline-offset: .22em; }
summary{cursor:pointer;padding:12px 0;color:#ffe1a0}
dl div{display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px solid #fff2}dd{color:var(--accent);margin:0;text-align:right}
</style>
