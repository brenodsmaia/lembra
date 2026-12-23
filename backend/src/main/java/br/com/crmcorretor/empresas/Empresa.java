package br.com.crmcorretor.empresas;

import br.com.crmcorretor.comum.Cadastro;
import br.com.crmcorretor.comum.Textos;
import jakarta.persistence.Entity;
import org.hibernate.annotations.DynamicUpdate;

@Entity
@DynamicUpdate // grava só o que mudou: "falei hoje" e "dei parabéns" simultâneos não se apagam
public class Empresa extends Cadastro {
    private String nomeFantasia;
    private String cnpj;
    private String telefoneDecisor;
    private String telefoneRh;
    private String telefoneContato;
    private String responsavel;

    protected Empresa() {}

    public Empresa(Long corretorId, EmpresaDados dados) {
        super(corretorId);
        atualizar(dados);
    }

    void atualizar(EmpresaDados d) {
        nomeFantasia = d.nomeFantasia().trim();
        cnpj = Textos.cnpj(d.cnpj());
        telefoneDecisor = Textos.telefone(d.telefoneDecisor());
        telefoneRh = Textos.telefone(d.telefoneRh());
        telefoneContato = Textos.telefone(d.telefoneContato());
        responsavel = Textos.opcional(d.responsavel());
        acompanhar(d.situacao(), d.dataPlano(), d.ultimoContato(), d.nascimento());
        definirPlano(d.operadora(), d.plano());
    }

    public String getNomeFantasia() { return nomeFantasia; }
    public String getCnpj() { return cnpj; }
    public String getTelefoneDecisor() { return telefoneDecisor; }
    public String getTelefoneRh() { return telefoneRh; }
    public String getTelefoneContato() { return telefoneContato; }
    public String getResponsavel() { return responsavel; }
}
