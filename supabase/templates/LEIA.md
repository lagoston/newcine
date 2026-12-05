# E-mails da conta (Supabase Auth)

02/12/2026. O Supabase não lê esta pasta: os modelos são colados à mão no
painel, em Authentication → Emails. Esta pasta guarda a versão em uso.

| Modelo no painel | Assunto (Subject) | Corpo (Message body) |
|---|---|---|
| Confirm signup | ver abaixo | `confirmar-cadastro.html` |
| Reset password | ver abaixo | `trocar-senha.html` |
| Magic Link | ver abaixo | `link-magico.html` (05/12/2026: o código para quem já tem conta e usa a porta dos reels) |

Assunto do **Confirm signup** (o código no assunto deixa o iPhone sugerir o
código no campo do app):

```
{{ $en := false }}{{ with .Data }}{{ with .lang }}{{ if eq (printf "%v" .) "en" }}{{ $en = true }}{{ end }}{{ end }}{{ end }}{{ if $en }}{{ .Token }} is your CineOracle code{{ else }}{{ .Token }} é o seu código do CineOracle{{ end }}
```

Assunto do **Reset password**:

```
{{ $en := false }}{{ with .Data }}{{ with .lang }}{{ if eq (printf "%v" .) "en" }}{{ $en = true }}{{ end }}{{ end }}{{ end }}{{ if $en }}Change your CineOracle password{{ else }}Troque sua senha do CineOracle{{ end }}
```

Assunto do **Magic Link** (05/12/2026; o mesmo truque do código no assunto):

```
{{ $en := false }}{{ with .Data }}{{ with .lang }}{{ if eq (printf "%v" .) "en" }}{{ $en = true }}{{ end }}{{ end }}{{ end }}{{ if $en }}{{ .Token }} is your CineOracle code{{ else }}{{ .Token }} é o seu código do CineOracle{{ end }}
```

Regras:

- O Supabase monta os e-mails com `html/template` do Go. Um erro ao montar
  (dado faltando, tipo errado) = e-mail não enviado. Por isso os `{{ with }}`
  e o `printf "%v"`: testar qualquer mudança com dados faltando antes de colar.
- O idioma vem de `lang` nos metadados do cadastro (`src/lib/auth.tsx`).
  Contas sem `lang` recebem em português.
- Os botões usam o `{{ .ConfirmationURL }}` (passa pelo Supabase, que confirma
  ali mesmo e volta para o site). Não trocar pelo `token_hash` em
  `/auth/confirmar` (`src/pages/ConfirmEmail.tsx`) enquanto houver aparelhos com
  versões do site anteriores a 02/12/2026 guardadas: elas não conhecem esse
  endereço, mandam para a home e a confirmação se perde.
- Imagens em `public/email/` com `-v1` no nome. Para trocar uma imagem, criar
  `-v2` e mudar o modelo (o cache delas é de 1 ano).
