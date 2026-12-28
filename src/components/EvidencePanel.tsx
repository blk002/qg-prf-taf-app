import { ChevronDown, ExternalLink } from 'lucide-react';
import { STUDIES, studyUrl, type TemplateEvidence } from '../domain/trainingEvidence';

/** Explica a escolha de uma ficha ou da agenda e leva aos estudos no PubMed. */
export function EvidencePanel({
  title,
  evidence,
  className = '',
}: {
  title: string;
  evidence: TemplateEvidence | undefined;
  className?: string;
}) {
  if (!evidence) return null;
  return (
    <details className={`group border-[#D6D2C7] dark:border-[#26262E] ${className}`}>
      <summary className="min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-sm font-semibold text-[#111114] dark:text-[#F5F4EF]">
        <span>{title}</span>
        <ChevronDown className="w-4 h-4 shrink-0 text-[#6B6B76] dark:text-[#8A8A96] transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-4 pb-4 space-y-4">
        <p className="text-sm text-[#47474F] dark:text-[#C4C4CC] leading-relaxed">{evidence.summary}</p>
        {evidence.choices.map((choice) => (
          <div key={choice.what} className="space-y-2">
            <h3 className="text-sm font-semibold text-[#111114] dark:text-[#F5F4EF]">{choice.what}</h3>
            <ul className="space-y-3">
              {choice.studies.map((key) => {
                const study = STUDIES[key];
                return (
                  <li key={key} className="text-xs text-[#47474F] dark:text-[#C4C4CC] leading-relaxed">
                    <p>{study.finding}</p>
                    {study.limit && (
                      <p className="text-[#6B6B76] dark:text-[#8A8A96]">
                        <strong>Limite:</strong> {study.limit}
                      </p>
                    )}
                    <a
                      href={studyUrl(study)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] inline-flex items-center gap-1.5 font-semibold text-[#8F6204] dark:text-[#EAB308] underline underline-offset-2"
                    >
                      <span>{study.ref}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        <p className="text-xs text-[#6B6B76] dark:text-[#8A8A96] leading-relaxed">
          <strong>O que ainda não tem prova direta:</strong> {evidence.gaps}
        </p>
      </div>
    </details>
  );
}
