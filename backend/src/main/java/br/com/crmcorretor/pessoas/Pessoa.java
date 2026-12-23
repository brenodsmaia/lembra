package br.com.crmcorretor.pessoas;

import br.com.crmcorretor.comum.Cadastro;
import br.com.crmcorretor.comum.Textos;
import jakarta.persistence.Entity;
import org.hibernate.annotations.DynamicUpdate;

@Entity
@DynamicUpdate // grava só o que mudou: "falei hoje" e "dei parabéns" simultâneos não se apagam
public class Pessoa extends Cadastro {
    private String nome;
    private String telefone;
    private String telefone2;

    protected Pessoa() {}

    public Pessoa(Long corretorId, PessoaDados dados) {
        super(corretorId);
        atualizar(dados);
    }

    void atualizar(PessoaDados d) {
        nome = d.nome().trim();
        telefone = Textos.telefone(d.telefone());
        telefone2 = Textos.telefone(d.telefone2());
        acompanhar(d.situacao(), d.dataPlano(), d.ultimoContato(), d.nascimento());
        definirPlano(d.operadora(), d.plano());
    }

    public String getNome() { return nome; }
    public String getTelefone() { return telefone; }
    public String getTelefone2() { return telefone2; }
}
