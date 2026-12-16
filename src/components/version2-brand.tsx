import Image from "next/image";

export function Version2Brand() {
  return (
    <span className="inline-flex shrink-0 items-center gap-2.5">
      <Image src="/assets/version2-mark.svg" alt="" width={29} height={29} unoptimized />
      <span className="text-lg leading-none font-bold">Version2</span>
    </span>
  );
}
