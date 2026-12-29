package br.com.lembra.contacts;

/** Which person or company something belongs to: exactly one of the two is filled. */
public record ContactKey(Long personId, Long companyId) {
    public static ContactKey person(Long id) { return new ContactKey(id, null); }

    public static ContactKey company(Long id) { return new ContactKey(null, id); }
}
