import { Brand } from "@/components/brand";
import { readLanguage } from "@/lib/locale";

export default async function NotFound() {
  const english = (await readLanguage()) === "en";
  return <main className="public-document">
    <Brand href={english ? "/" : "/pt-br"} />
    <h1>{english ? "Page not found" : "Página não encontrada"}</h1>
    <p>{english ? "Check the address or return to the home page." : "Confira o endereço ou volte à página inicial."}</p>
  </main>;
}
