package br.com.crmcorretor.importacao;

import br.com.crmcorretor.comum.Cadastro;
import br.com.crmcorretor.comum.RegraException;
import br.com.crmcorretor.comum.Textos;
import br.com.crmcorretor.empresas.Empresa;
import br.com.crmcorretor.empresas.EmpresaRepository;
import br.com.crmcorretor.pessoas.Pessoa;
import br.com.crmcorretor.pessoas.PessoaRepository;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Confere e grava as linhas, com as mesmas regras do cadastro feito um a um. */
@Service
class ImportacaoService {
    /** "repetida" avisa que já existe cadastro com o mesmo telefone ou CNPJ; não impede gravar. */
    record Conferencia(Map<String, String> erros, String repetida) {}

    record Resultado(int gravadas, List<Conferencia> conferencias) {}

    private final PessoaRepository pessoas;
    private final EmpresaRepository empresas;
    private final Validator validador;

    ImportacaoService(PessoaRepository pessoas, EmpresaRepository empresas, Validator validador) {
        this.pessoas = pessoas;
        this.empresas = empresas;
        this.validador = validador;
    }

    @Transactional(readOnly = true)
    Resultado conferir(Long corretorId, List<Linha> linhas) {
        return new Resultado(0, conferir(corretorId, linhas, new ArrayList<>()));
    }

    /** Grava tudo ou nada: se alguma linha tiver erro, devolve a conferência sem gravar. */
    @Transactional
    Resultado gravar(Long corretorId, List<Linha> linhas) {
        List<Cadastro> prontos = new ArrayList<>();
        List<Conferencia> conferencias = conferir(corretorId, linhas, prontos);
        if (prontos.size() < linhas.size()) return new Resultado(0, conferencias);
        for (Cadastro c : prontos) {
            if (c instanceof Pessoa p) pessoas.save(p);
            else if (c instanceof Empresa e) empresas.save(e);
        }
        return new Resultado(prontos.size(), conferencias);
    }

    private List<Conferencia> conferir(Long corretorId, List<Linha> linhas, List<Cadastro> prontos) {
        Set<String> cadastrados = new HashSet<>();
        pessoas.findByCorretorId(corretorId).forEach(p -> cadastrados.addAll(chaves(p)));
        empresas.findByCorretorId(corretorId).forEach(e -> cadastrados.addAll(chaves(e)));
        Set<String> nestaLista = new HashSet<>();
        List<Conferencia> conferencias = new ArrayList<>();
        for (Linha linha : linhas) {
            Map<String, String> erros = new LinkedHashMap<>();
            String repetida = null;
            try {
                Cadastro cadastro = linha.tipo() == Linha.Tipo.EMPRESA ? empresa(corretorId, linha, erros) : pessoa(corretorId, linha, erros);
                if (cadastro != null) {
                    List<String> chaves = chaves(cadastro);
                    if (chaves.stream().anyMatch(cadastrados::contains)) repetida = "Já está cadastrado";
                    else if (chaves.stream().anyMatch(nestaLista::contains)) repetida = "Repetido nesta lista";
                    nestaLista.addAll(chaves);
                    prontos.add(cadastro);
                }
            } catch (RegraException e) {
                erros.put(e.getCampo(), e.getMessage());
            }
            conferencias.add(new Conferencia(erros, repetida));
        }
        return conferencias;
    }

    private Pessoa pessoa(Long corretorId, Linha linha, Map<String, String> erros) {
        var dados = linha.paraPessoa();
        return valido(dados, erros) ? new Pessoa(corretorId, dados) : null;
    }

    private Empresa empresa(Long corretorId, Linha linha, Map<String, String> erros) {
        var dados = linha.paraEmpresa();
        return valido(dados, erros) ? new Empresa(corretorId, dados) : null;
    }

    private <T> boolean valido(T dados, Map<String, String> erros) {
        for (ConstraintViolation<T> v : validador.validate(dados)) {
            String campo = v.getPropertyPath().toString();
            erros.putIfAbsent(campo.equals("nomeFantasia") ? "nome" : campo, v.getMessage());
        }
        return erros.isEmpty();
    }

    private static List<String> chaves(Cadastro c) {
        List<String> chaves = new ArrayList<>();
        if (c instanceof Pessoa p) {
            chaves.add("tel " + p.getTelefone());
            if (Textos.opcional(p.getTelefone2()) != null) chaves.add("tel " + p.getTelefone2());
        } else if (c instanceof Empresa e) chaves.add("cnpj " + e.getCnpj());
        return chaves;
    }
}
