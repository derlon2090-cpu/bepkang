import { Sigma } from "lucide-react";

export function Brand() {
  return (
    <span className="wordmark">
      <span>
        <Sigma size={25} strokeWidth={2.7} />
      </span>
      كانجارو
    </span>
  );
}

export function Geometry() {
  return (
    <svg
      className="geometry"
      aria-hidden="true"
      viewBox="0 0 410 290"
      fill="none"
    >
      <g stroke="#ceffae" opacity=".45" strokeDasharray="4 6">
        <path d="M30 220H384M175 36V264M65 236L348 65" />
        <circle cx="217" cy="152" r="111" />
      </g>
      <g stroke="#064530" strokeLinejoin="round" strokeWidth="2.5">
        <path fill="#a5ed77" d="M20 209L148 151L174 180Z" />
        <path fill="#48c98d" d="M146 151L197 95L237 171L175 181Z" />
        <path fill="#caff85" d="M146 151L227 146L206 206Z" />
        <path fill="#ffe591" d="M206 206L203 233L251 243L224 217Z" />
        <path fill="#159e76" d="M197 95L266 72L236 171Z" />
        <path fill="#adf8b8" d="M236 171L266 72L299 99Z" />
        <path fill="#fff5c4" d="M252 135L309 149L302 170L288 156L238 159Z" />
        <path fill="#60d789" d="M266 73L240 14L275 40L288 64Z" />
        <path fill="#caff85" d="M287 71L284 15L305 47L300 72Z" />
        <path fill="#ffe591" d="M266 73L304 55L346 85L299 100Z" />
        <circle cx="307" cy="76" r="3" fill="#043d2b" />
      </g>
      <g stroke="#c6fe9a" strokeWidth="3" strokeLinecap="round">
        <path d="M73 92h22m-11-11v22M351 199l15 15m0-15-15 15" />
        <circle cx="126" cy="51" r="5" />
        <path d="M118 243l16-22 11 22z" />
      </g>
      <ellipse cx="236" cy="262" rx="69" ry="5" fill="#042e22" opacity=".5" />
    </svg>
  );
}
